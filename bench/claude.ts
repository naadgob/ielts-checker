// The gateway's "fetch", answered by "claude -p" on the Claude subscription.
import { spawn as nodeSpawn } from "node:child_process";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { StopRun } from "./request";

const again = "Run the same command again to do the rest.";
const planError = /(usage|session|weekly|5-hour) limit|hit your .*limit|limit reached|not logged in|\/login|invalid api key|authenticat|oauth|credit balance/i;

/** "anthropic/claude-haiku-5.5" is "claude-haiku-5-5" there. */
export const cliName = (id: string) => id.replace("anthropic/", "").replaceAll(".", "-");

/** Why the run has to stop after this answer, if the plan is nearly used up. */
function limitReached(info: any) {
  const full = [info?.unifiedWindows?.five_hour, info?.unifiedWindows?.seven_day].find(window => window?.utilization >= 0.9);
  if (!full && (!info?.status || info.status.startsWith("allowed"))) return;
  const resets = full?.resetsAt ?? info.resetsAt;
  return `The subscription limit is ${full ? "almost " : ""}reached`
    + (resets ? `, it resets ${new Date(resets * 1000).toLocaleString("ru-RU")}` : "") + `. ${again}`;
}

export function claudeFetch({ spawn = nodeSpawn, bin = process.env.CLAUDE_BIN || "claude" } = {}): typeof fetch {
  let halted: string | undefined;

  function run(args: string[], cwd: string, input: string, signal?: AbortSignal | null) {
    // With an API key in the environment (.env.local has one for the site) claude would bill it, not the subscription.
    const { ANTHROPIC_API_KEY, ANTHROPIC_AUTH_TOKEN, ...env } = process.env;
    return new Promise<{ out: string; err: string }>((resolve, reject) => {
      if (signal?.aborted) return reject(signal.reason);
      const child = spawn(bin, args, { cwd, env, shell: false, windowsHide: true });
      const kill = () => void child.kill("SIGKILL");
      signal?.addEventListener("abort", kill, { once: true });
      let out = "";
      let err = "";
      child.stdout!.setEncoding("utf8").on("data", chunk => out += chunk);
      child.stderr!.setEncoding("utf8").on("data", chunk => err += chunk);
      child.on("error", error => reject(new StopRun(
        `Cannot start "${bin}" (${(error as NodeJS.ErrnoException).code ?? error.name}). Set CLAUDE_BIN to claude.exe.`)));
      child.on("close", () => {
        signal?.removeEventListener("abort", kill);
        if (signal?.aborted) reject(signal.reason);
        else resolve({ out, err });
      });
      child.stdin!.on("error", () => {}); // It died before reading: "close" tells.
      child.stdin!.end(input + "\n");
    });
  }

  return async (_url, init) => {
    if (halted) throw new StopRun(halted);
    const body = JSON.parse(String(init!.body));
    const [system, user] = body.messages;
    const model = cliName(body.model);
    const content = typeof user.content === "string" ? [{ type: "text", text: user.content }]
      : user.content.map((part: any) => {
        if (part.type !== "image_url") return part;
        const [, media_type, data] = /^data:([^;]+);base64,(.*)$/s.exec(part.image_url.url)!;
        return { type: "image", source: { type: "base64", media_type, data } };
      });

    const folder = await mkdtemp(join(tmpdir(), "bench-claude-"));
    let out: string;
    let err: string;
    try {
      // The model starts in an empty folder: it must not see graded/.
      const cwd = join(folder, "empty");
      await mkdir(cwd);
      const systemFile = join(folder, "system.md");
      await writeFile(systemFile, system.content);
      ({ out, err } = await run(["-p", "--model", model,
        // Haiku 4.5 does not know effort.
        ...(model.startsWith("claude-haiku-4") ? [] : ["--effort", body.reasoning.effort]),
        "--tools", "", "--safe-mode", "--strict-mcp-config", "--no-session-persistence",
        "--system-prompt-file", systemFile, "--input-format", "stream-json", "--output-format", "stream-json",
        "--verbose", "--json-schema", JSON.stringify(body.response_format.json_schema.schema)],
      cwd, JSON.stringify({ type: "user", message: { role: "user", content } }), init!.signal));
    } finally {
      await rm(folder, { recursive: true, force: true, maxRetries: 3 }).catch(() => {});
    }

    const events = out.split("\n").flatMap(line => {
      try {
        return line.trim() ? [JSON.parse(line)] : [];
      } catch {
        return [];
      }
    });
    for (const event of events) {
      if (event.type === "rate_limit_event") halted ??= limitReached(event.rate_limit_info);
    }
    const result = events.findLast(event => event.type === "result");
    const failed = !result || result.is_error;
    if (failed) {
      const text = String(result?.result ?? result?.errors?.join(" ") ?? err).slice(0, 300);
      const status: number | undefined = result?.api_error_status ?? undefined;
      if (status === 401 || status === 403 || planError.test(text) || halted) {
        throw new StopRun(halted ?? `claude cannot go on: ${text}. ${again}`);
      }
      // "error_..." is the model not managing the answer: a refusal, counted below with its tokens.
      if (status || !result?.subtype?.startsWith("error")) return new Response(text, { status: status ?? 500 });
    }

    const same = (name: string) => new RegExp(`^${model}(-\\d{8})?(\\[.*\\])?$`).test(name);
    const used = Object.keys(result.modelUsage ?? {});
    const said = events.findLast(event => event.type === "assistant")?.message?.model;
    const wrong = [...used, ...(said ? [said] : [])].find(name => !same(name));
    const answer = result.structured_output;
    const problem = wrong || !used.length ? `another model answered: ${wrong ?? "unknown"}`
      : answer === undefined || answer === null ? (result.is_error ? result.subtype : "no structured_output") : null;
    const usage = result.usage ?? {};
    return Response.json({
      model: wrong ?? used[0] ?? null,
      choices: [{ finish_reason: problem ?? "stop", message: { content: problem ? null : JSON.stringify(answer) } }],
      usage: {
        prompt_tokens: (usage.input_tokens ?? 0) + (usage.cache_creation_input_tokens ?? 0) + (usage.cache_read_input_tokens ?? 0),
        completion_tokens: usage.output_tokens ?? 0,
        completion_tokens_details: { reasoning_tokens: usage.output_tokens_details?.thinking_tokens ?? 0 },
      },
    });
  };
}
