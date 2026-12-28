import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";
import { rawAnalysis, rawBands } from "./review/test-answers";

// Both APIs are one fake server on localhost: the script must never reach the real ones from a test.
let server: Server, url: string, dir: string;
let sent: { path: string; body: string }[];
let failAnalysis: (body: string) => boolean;

const essay = "The first essay says that prison is expensive and it do not stop crime, so schools and jobs are a much better answer.";
const criteria = { task: 6, coherence: 6, vocabulary: 6, grammar: 6 };

beforeEach(async () => {
  sent = [];
  failAnalysis = () => false;
  dir = mkdtempSync(join(tmpdir(), "ielts-graded-"));
  server = createServer(async (request, response) => {
    let body = "";
    for await (const chunk of request) body += chunk;
    sent.push({ path: request.url!, body });
    response.setHeader("Content-Type", "application/json");
    if (request.url === "/v1/messages") {
      return response.end(JSON.stringify({ id: "m", type: "message", role: "assistant", model: "claude-sonnet-5-6",
        content: [{ type: "text", text: JSON.stringify(rawBands()) }], stop_reason: "end_turn", stop_sequence: null,
        usage: { input_tokens: 5000, output_tokens: 1000 } }));
    }
    if (failAnalysis(body)) return response.writeHead(500).end("{}");
    const correction = (text: string) => ({ quote: { paragraph: 1, text }, corrected: "does not", why: "Agreement.",
      type: "Grammar", criterion: "grammar", serious: false });
    response.end(JSON.stringify({ status: "completed", usage: { input_tokens: 4000, output_tokens: 2000 },
      output: [{ type: "message", content: [{ type: "output_text",
        text: JSON.stringify({ ...rawAnalysis(), corrections: [correction("do not"), correction("not in the essay")] }) }] }] }));
  });
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  url = "http://127.0.0.1:" + (server.address() as AddressInfo).port;
});

afterEach(async () => {
  await new Promise(resolve => server.close(resolve));
  rmSync(dir, { recursive: true, force: true });
});

const save = (name: string, value: unknown, folder = dir) => writeFileSync(join(folder, name), JSON.stringify(value));

function run(args: string[], env: Record<string, string> = {}, folder = dir) {
  return new Promise<{ status: number | null; stdout: string; stderr: string }>(resolve => {
    const child = spawn(process.execPath, ["scripts/compare-reviews.mjs", folder, ...args], { env: { ...process.env,
      ANTHROPIC_BASE_URL: url, OPENAI_BASE_URL: url, ANTHROPIC_API_KEY: "fake-anthropic", OPENAI_API_KEY: "fake-openai", ...env } });
    let stdout = "", stderr = "";
    child.stdout.on("data", data => { stdout += data; });
    child.stderr.on("data", data => { stderr += data; });
    child.on("close", status => resolve({ status, stdout, stderr }));
  });
}

it("compares the bands of an older file and asks for no analysis", async () => {
  save("a.json", { question: "Is prison the best answer?", essay, criteria });
  const { status, stdout, stderr } = await run(["--yes"]);
  expect(stderr).toBe("");
  expect(status).toBe(0);
  expect(sent.map(({ path }) => path)).toEqual(["/v1/messages"]);
  expect(stdout).toContain("Compared with the teacher: 1 of 1.");
  // 5000 × $2 + 1000 × $10 per million
  expect(stdout).toContain("Total price: $0.0200.");
  expect(existsSync(join(dir, "out"))).toBe(false);
});

it("sends a Task 1 essay with its chart to both models and keeps the answer", async () => {
  save("one.json", { taskId: "task1-electricity", essay });
  const { status, stdout } = await run(["--analysis", "--yes"]);
  expect(status).toBe(0);
  expect(sent.map(({ path }) => path)).toEqual(["/v1/messages", "/v1/responses"]);
  for (const { body } of sent) {
    expect(body).toContain("The bar chart shows how much electricity one region produced");
    expect(body).toContain("Terawatt-hours a year");
  }
  expect(sent[1]!.body).toContain('<bands task=\\"6\\" coherence=\\"6\\" vocabulary=\\"7\\" grammar=\\"6\\" />');
  expect(stdout).toContain("Compared with the teacher: 0 of 1.");
  expect(stdout).toContain("Total price: $0.0340.");
  expect(stdout).toMatch(/Seconds, analysis: median/);
  const saved = JSON.parse(readFileSync(join(dir, "out", "one.json"), "utf8"));
  expect(saved.raw.corrections).toHaveLength(2);
  expect(saved.analysis.corrections).toHaveLength(1);
});

it("goes on after a failed analysis and counts what was paid", async () => {
  save("a.json", { question: "Question A?", essay });
  save("b.json", { question: "Question B?", essay });
  failAnalysis = body => body.includes("Question A?");
  const { status, stdout } = await run(["--analysis", "--yes"]);
  expect(status).toBe(0);
  expect(sent).toHaveLength(4);
  expect(existsSync(join(dir, "out", "a.json"))).toBe(false);
  expect(existsSync(join(dir, "out", "b.json"))).toBe(true);
  expect(stdout).toContain("Total price: $0.0540, plus requests that ended without a token count");
});

it("does not read its own answers as essays and stops at the limit", async () => {
  for (const name of ["a.json", "b.json", "c.json"]) save(name, { question: name + "?", essay });
  await run(["--analysis", "--limit", "1", "--yes"]);
  const { stdout } = await run(["--limit", "2", "--yes"]);
  expect(stdout).toContain("Essays: 2 of 3.");
  expect(sent.filter(({ path }) => path === "/v1/messages")).toHaveLength(3);
});

it("sends nothing when something is wrong", async () => {
  // At the same time: each run starts its own Node.
  await Promise.all(([
    ["no --yes", {}, ["--analysis"], {}, "Nothing was sent"],
    ["no OpenAI key", {}, ["--analysis", "--yes"], { OPENAI_API_KEY: "" }, "OPENAI_API_KEY is not set"],
    ["question and taskId", { taskId: "task1-electricity" }, ["--yes"], {}, "not both"],
    ["unknown task", { question: undefined, taskId: "task1-none" }, ["--yes"], {}, "no Task 1 task"],
    ["half of the bands", { criteria: { task: 6 } }, ["--yes"], {}, "whole bands 1-9"],
    ["wrong limit", {}, ["--limit", "0", "--yes"], {}, "--limit needs"],
    ["unknown flag", {}, ["--analisys", "--yes"], {}, "Use: node"],
  ] as [string, object, string[], Record<string, string>, string][]).map(async ([what, change, args, env, message]) => {
    const folder = mkdtempSync(join(dir, "case-"));
    save("a.json", { question: "Good question?", essay, criteria }, folder);
    save("b.json", { question: "Question?", essay, criteria, ...change }, folder);
    const { status, stderr } = await run(args, env, folder);
    expect(status, what).toBe(1);
    expect(stderr, what).toContain(message);
    expect(stderr, what).not.toContain("fake-");
  }));
  expect(sent).toEqual([]);
});
