import base64
import json
import os
from pathlib import Path
import queue
import struct
import subprocess
import threading
import tempfile
from time import monotonic
import zlib


def blue_png():
    def chunk(kind, data):
        return (
            struct.pack(">I", len(data)) + kind + data
            + struct.pack(">I", zlib.crc32(kind + data))
        )

    size = 64
    return (
        b"\x89PNG\r\n\x1a\n"
        + chunk(b"IHDR", struct.pack(">IIBBBBB", size, size, 8, 2, 0, 0, 0))
        + chunk(b"IDAT", zlib.compress((b"\0" + b"\0\0\xff" * size) * size))
        + chunk(b"IEND", b"")
    )


class AppServer:
    def __init__(self, cwd, options=(), stop=None):
        binary = os.environ.get("CODEX_APP_RUNTIME_CLI_PATH", "codex")
        self.process = subprocess.Popen(
            [binary, "app-server", "--stdio", *options],
            cwd=cwd, stdin=subprocess.PIPE, stdout=subprocess.PIPE,
            encoding="utf-8", text=True, bufsize=1,
        )
        self.incoming = queue.Queue()
        self.stop = stop
        threading.Thread(target=self.read_stdout, daemon=True).start()
        self.message_id = 0
        self.pending = []
        self.call("initialize", {
            "clientInfo": {"name": "ielts-evaluation", "title": None, "version": "1"},
            "capabilities": {"experimentalApi": True, "requestAttestation": False},
        })
        self.send({"method": "initialized"})

    def read_stdout(self):
        for line in self.process.stdout:
            try:
                self.incoming.put(json.loads(line))
            except json.JSONDecodeError:
                continue
        self.incoming.put(None)

    def receive(self):
        deadline = monotonic() + 900
        while self.stop is None or not self.stop.is_set():
            try:
                packet = self.incoming.get(timeout=1)
                break
            except queue.Empty:
                if monotonic() > deadline:
                    raise RuntimeError("Codex app-server response timed out") from None
        else:
            raise RuntimeError("Stopped scheduling after an evaluation error")
        if packet is None:
            raise RuntimeError("Codex app-server closed its output")
        if "id" in packet and "method" in packet:
            raise RuntimeError(f"Unexpected server request: {packet['method']}")
        return packet

    def send(self, packet):
        self.process.stdin.write(json.dumps(packet) + "\n")
        self.process.stdin.flush()

    def call(self, method, params):
        self.message_id += 1
        self.send({"id": self.message_id, "method": method, "params": params})
        while True:
            packet = self.receive()
            if packet.get("id") != self.message_id:
                self.pending.append(packet)
                continue
            if "error" in packet:
                raise RuntimeError(f"{method}: {packet['error']}")
            return packet["result"]

    def grade(self, model, instruction, text, image_url, schema, provider=None, mode="base", effort="medium"):
        started = self.call("thread/start", {
            "model": model,
            "modelProvider": provider,
            "allowProviderModelFallback": False,
            "ephemeral": True,
            "isolatedDynamicTools": True,
            "dynamicTools": [],
            "environments": [],
            "baseInstructions": instruction if mode in ("base", "base_only", "both") else "",
            "developerInstructions": instruction if mode in ("developer", "both") else (None if mode == "base_only" else ""),
            "approvalPolicy": "never",
            "experimentalRawEvents": True,
        })
        if started["model"] != model or started.get("isolatedDynamicTools") is not True:
            raise RuntimeError("Thread did not confirm exact model and tool isolation")
        if started.get("instructionSources"):
            raise RuntimeError("Thread loaded extra instruction files")
        thread_id = started["thread"]["id"]
        if mode == "inject":
            self.call("thread/inject_items", {
                "threadId": thread_id,
                "items": [{
                    "type": "message",
                    "role": "system",
                    "content": [{"type": "input_text", "text": instruction}],
                }],
            })
        content = [{"type": "image", "url": image_url}] if image_url else []
        content.append({"type": "text", "text": text, "text_elements": []})
        self.call("turn/start", {
            "threadId": thread_id,
            "effort": effort,
            "environments": [],
            "input": content,
            "outputSchema": schema,
        })
        answer = None
        raw_answer = None
        usage = None
        refused = False
        while True:
            event = self.pending.pop(0) if self.pending else self.receive()
            params = event.get("params", {})
            if params.get("threadId") != thread_id:
                continue
            method = event.get("method")
            if method == "thread/tokenUsage/updated":
                usage = usage or params["tokenUsage"]["last"]
            if method == "rawResponse/completed" and params.get("usage"):
                usage = params["usage"]
            if method == "rawResponseItem/completed":
                item = params["item"]
                if item["type"] == "message" and item.get("role") == "assistant":
                    parts = [p for p in item["content"] if p["type"] in ("output_text", "refusal")]
                    if parts:
                        refused = any(p["type"] == "refusal" for p in parts)
                        raw_answer = "".join(p.get("text", p.get("refusal", "")) for p in parts)
            if method == "error":
                error = params["error"]
                if "limit" in json.dumps(error).lower() or "429" in json.dumps(error):
                    raise RuntimeError(f"Service limit: {error.get('codexErrorInfo')}")
            if method == "item/completed":
                item = params["item"]
                if item["type"] == "agentMessage":
                    answer = item["text"]
            if method == "turn/completed":
                turn = params["turn"]
                answer = raw_answer if raw_answer is not None else answer
                if turn["status"] != "completed" or answer is None:
                    raise RuntimeError(f"Turn did not return text: {turn.get('error')}")
                return answer, usage, refused

    def close(self):
        self.process.stdin.close()
        try:
            self.process.wait(timeout=5)
        except subprocess.TimeoutExpired:
            self.process.terminate()
            self.process.wait(timeout=5)


if __name__ == "__main__":
    schema = {
        "type": "object",
        "properties": {"color": {"type": "string"}},
        "required": ["color"],
        "additionalProperties": False,
    }
    image = "data:image/png;base64," + base64.b64encode(blue_png()).decode("ascii")
    with tempfile.TemporaryDirectory(prefix="ielts-clean-", ignore_cleanup_errors=True) as empty_dir:
        server = AppServer(Path(empty_dir))
        try:
            response, _, _ = server.grade(
                "gpt-6-luna", "Answer in English.", "What color is the square?", image, schema,
                mode="developer",
            )
            assert json.loads(response) == {"color": "blue"}, response
            print("Isolated Luna image and structured output confirmed.")
        finally:
            server.close()
