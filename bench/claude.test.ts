import { EventEmitter } from "node:events";
import { existsSync } from "node:fs";
import { PassThrough } from "node:stream";
import { describe, expect, it, vi } from "vitest";
import { claudeFetch } from "./claude";
import { folderWith, task2 } from "./helpers";
import { StopRun, send } from "./request";
import { main, readOptions } from "./run";
import { readRows, resultsFile } from "./rows";
import { writeReport } from "./report";

type Call = { bin: string; args: string[]; options: any; stdin: string; killed: boolean };

/** A claude process that prints these events. With no events it never ends by itself. */
function fakeClaude(...runs: (object[] | null)[]) {
  const calls: Call[] = [];
  const spawn = ((bin: string, args: string[], options: any) => {
    const child = Object.assign(new EventEmitter(), {
      stdin: new PassThrough(), stdout: new PassThrough(), stderr: new PassThrough(),
      kill: () => { call.killed = true; setImmediate(() => child.emit("close", null)); return true; },
    });
    const call: Call = { bin, args, options, stdin: "", killed: false };
    const events = runs[Math.min(calls.length, runs.length - 1)];
    calls.push(call);
    child.stdin.on("data", chunk => call.stdin += chunk);
    child.stdin.on("finish", () => {
      if (!events) return;
      child.stdout.end(events.map(event => JSON.stringify(event)).join("\n") + "\n");
      child.stdout.on("end", () => child.emit("close", 0));
    });
    return child;
  }) as any;
  return { calls, fetch: claudeFetch({ spawn, bin: "claude.exe" }) };
}

const result = (more: object = {}) => ({
  type: "result", subtype: "success", is_error: false, structured_output: { band: 6 },
  modelUsage: { "claude-haiku-5-5": {} },
  usage: {
    input_tokens: 10, cache_creation_input_tokens: 20, cache_read_input_tokens: 30, output_tokens: 40,
    output_tokens_details: { thinking_tokens: 5 },
  }, ...more,
});
const limit = (info: object) => ({ type: "rate_limit_event", rate_limit_info: info });

const body = (content: unknown = "Text", model = "anthropic/claude-haiku-5.5") => JSON.stringify({
  model, messages: [{ role: "system", content: "Judge it." }, { role: "user", content }],
  response_format: { json_schema: { schema: { type: "object" } } }, reasoning: { effort: "medium" },
});
const transport = (fetch: typeof globalThis.fetch) => ({ fetch, key: "subscription", sleep: vi.fn(async () => {}) });
const ask = async (events: object[], sent = body()) => (await send(sent, transport(fakeClaude(events).fetch))).json as any;

describe("claude as fetch", () => {
  it("gives the structured output and the tokens as a chat completion", async () => {
    const claude = fakeClaude([limit({ status: "allowed" }), result()]);
    const sent = await send(body(), transport(claude.fetch));
    expect(sent.json).toEqual({
      model: "claude-haiku-5-5",
      choices: [{ finish_reason: "stop", message: { content: "{\"band\":6}" } }],
      usage: { prompt_tokens: 60, completion_tokens: 40, completion_tokens_details: { reasoning_tokens: 5 } },
    });
    const { bin, args, options, stdin } = claude.calls[0]!;
    expect(bin).toBe("claude.exe");
    expect(args.join(" ")).toContain("-p --model claude-haiku-5-5 --effort medium --tools  --safe-mode --strict-mcp-config");
    expect(args.at(-1)).toBe("{\"type\":\"object\"}");
    expect(options.shell).toBe(false);
    expect(options.env).not.toHaveProperty("ANTHROPIC_API_KEY");
    expect(existsSync(options.cwd)).toBe(false); // Removed afterwards.
    expect(JSON.parse(stdin)).toEqual({ type: "user", message: { role: "user", content: [{ type: "text", text: "Text" }] } });
  });

  it("sends the picture as an image, and no effort to Haiku 4.5", async () => {
    const claude = fakeClaude([result({ modelUsage: { "claude-haiku-4-5-20251001": {} } })]);
    const picture = { type: "image_url", image_url: { url: "data:image/png;base64,AAAA" } };
    const sent = await send(body([picture, { type: "text", text: "T" }], "anthropic/claude-haiku-4.5"), transport(claude.fetch));
    expect((sent.json as any).choices[0].finish_reason).toBe("stop");
    expect(claude.calls[0]!.args).not.toContain("--effort");
    expect(JSON.parse(claude.calls[0]!.stdin).message.content).toEqual([
      { type: "image", source: { type: "base64", media_type: "image/png", data: "AAAA" } }, { type: "text", text: "T" },
    ]);
  });

  it("is an error without structured output or with another model", async () => {
    expect((await ask([result({ structured_output: undefined })])).choices[0])
      .toEqual({ finish_reason: "no structured_output", message: { content: null } });
    expect((await ask([result({ is_error: true, subtype: "error_max_structured_output_retries", structured_output: undefined })]))
      .choices[0].finish_reason).toBe("error_max_structured_output_retries");
    const other = await ask([result({ modelUsage: { "claude-sonnet-5-5": {} } })], body("T", "anthropic/claude-sonnet-5"));
    expect(other.choices[0].finish_reason).toContain("another model");
    expect(other.model).toBe("claude-sonnet-5-5");
  });

  it("stops on a limit or no login, without a row", async () => {
    for (const events of [
      [result({ is_error: true, result: "You've hit your usage limit" })],
      [result({ is_error: true, api_error_status: 401, result: "no" })],
      [limit({ status: "rejected", resetsAt: 1_800_000_000 }), result({ is_error: true, api_error_status: 429, result: "429" })],
    ]) {
      await expect(send(body(), transport(fakeClaude(events).fetch))).rejects.toThrow(StopRun);
    }
  });

  it("keeps the answer that says the limit is near, then stops", async () => {
    const claude = fakeClaude([limit({ status: "allowed_warning", unifiedWindows: { seven_day: { utilization: 0.91 } } }), result()]);
    expect((await send(body(), transport(claude.fetch))).json).toBeDefined();
    await expect(send(body(), transport(claude.fetch))).rejects.toThrow(/almost reached/);
    expect(claude.calls).toHaveLength(1);
  });

  it("kills the process on a timeout", async () => {
    const claude = fakeClaude(null);
    const controller = new AbortController();
    setTimeout(() => controller.abort(new DOMException("late", "TimeoutError")), 50);
    await expect(claude.fetch("x", { body: body(), signal: controller.signal })).rejects.toMatchObject({ name: "TimeoutError" });
    expect(claude.calls[0]!.killed).toBe(true);
  });
});

describe("--subscription", () => {
  it("has its own models and needs --yes but no key", async () => {
    expect(readOptions(["--subscription"]).models).toEqual(["haiku", "haiku45", "sonnet", "sonnet55", "sonnet5"]);
    expect(readOptions(["--subscription"]).concurrent).toBe(5);
    expect(readOptions([]).models).toEqual(["haiku", "luna", "terra", "gemini", "sonnet", "opus"]);
    expect(() => readOptions(["--subscription", "--models", "luna"])).toThrow(/--models/);
    expect(() => readOptions(["--concurrent", "9"])).toThrow(/--concurrent/);

    const folder = await folderWith({ "a.json": task2("a") });
    const claude = fakeClaude([result()]);
    const args = ["--subscription", "--models", "haiku", "--variants", "split"];
    await main(args, folder, undefined, () => {}, claude.fetch);
    expect(claude.calls).toHaveLength(0);
    claude.calls.length = 0;
    const one = fakeClaude([result({ structured_output: { evidence: "e", limit: "l", band: 6 } })]);
    await main([...args, "--yes", "--max-usd", "0"], folder, undefined, () => {}, one.fetch);
    expect(readRows(resultsFile(folder, false, true))).toHaveLength(4);
    expect(readRows(resultsFile(folder, false))).toEqual([]);
    const report = await writeReport(folder, false, () => {}, true);
    expect(report.configs[0]).toMatchObject({ scored: 1, error: 0 });
  });
});
