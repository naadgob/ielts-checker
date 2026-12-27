import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { loadEssays } from "./essays";
import { folderWith, task2 } from "./helpers";
import { StopRun } from "./request";
import { writeReport } from "./report";
import { main, runJobs } from "./run";
import { readRows } from "./rows";
import { plan, type Variant } from "./variants";

const answer = (content: string) => Response.json({
  model: "m", choices: [{ finish_reason: "stop", message: { content } }],
  usage: { prompt_tokens: 1_000_000, completion_tokens: 100_000 },
});
const one = () => answer(JSON.stringify({ evidence: "e", limit: "l", band: 6 }));

async function setup(variant: Variant = "split") {
  const folder = await folderWith({ "a.json": task2("a") });
  const { essays } = await loadEssays(folder);
  const jobs = plan(essays, [], { models: ["sonnet"], variants: [variant], efforts: ["medium"], anchors: false, repeat: 1 });
  return { jobs, file: join(folder, "runs", "results.jsonl") };
}

const run = (file: string, fetch: unknown, maxUsd = 100) =>
  ({ file, maxUsd, fetch: fetch as typeof globalThis.fetch, key: "secret-key", sleep: vi.fn(async () => {}) });

describe("runJobs", () => {
  it("does not send a good request again, but sends a refused one", async () => {
    const { jobs, file } = await setup();
    const first = vi.fn().mockImplementation(async () => one()).mockImplementationOnce(async () => answer("{ no"));
    expect(await runJobs(jobs, run(file, first))).toMatchObject({ sent: 4, failed: 1 });
    // The refusal is paid for: $2 in and $1 out.
    expect(readRows(file).find(row => row.error)).toMatchObject({ error: "answer is not JSON", usd: 3 });
    const second = vi.fn().mockImplementation(async () => one());
    expect(await runJobs(jobs, run(file, second))).toMatchObject({ sent: 1, skipped: 3, failed: 0 });
    expect(second).toHaveBeenCalledTimes(1);
  });

  it("tries again after 429 and waits as asked", async () => {
    const { jobs, file } = await setup();
    const fetch = vi.fn().mockImplementation(async () => one())
      .mockImplementationOnce(async () => new Response("", { status: 429, headers: { "retry-after": "7" } }));
    const options = run(file, fetch);
    expect(await runJobs(jobs, options)).toMatchObject({ sent: 4, failed: 0 });
    expect(options.sleep).toHaveBeenCalledWith(7000);
    expect(readRows(file).map(row => row.attempts).sort()).toEqual([1, 1, 1, 2]);
  });

  it("gives up after two more tries", async () => {
    const { jobs, file } = await setup("site");
    const fetch = vi.fn(async () => { throw new TypeError("fetch failed"); });
    await runJobs(jobs, run(file, fetch));
    expect(fetch).toHaveBeenCalledTimes(3);
    expect(readRows(file)[0]).toMatchObject({ error: "network error", usd: 0 });
  });

  it("stops everything on 401", async () => {
    const { jobs, file } = await setup();
    const many = [...jobs, ...jobs.map(job => ({ ...job, key: job.key + "2" }))];
    const fetch = vi.fn(async () => new Response("no", { status: 401 }));
    await expect(runJobs(many, run(file, fetch))).rejects.toThrow(StopRun);
    expect(fetch).toHaveBeenCalledTimes(4);
    expect(readRows(file)).toEqual([]);
  });

  it("starts nothing new when the money is spent", async () => {
    const { jobs, file } = await setup();
    const many = [...jobs, ...jobs.map(job => ({ ...job, key: job.key + "2" }))];
    // $3 each, four at once: after the first answer $3 is spent and one more starts, after the second nothing.
    expect(await runJobs(many, run(file, async () => one(), 5))).toMatchObject({ sent: 5, notDone: 3, usd: 15 });
  });
});

describe("the commands", () => {
  it("send nothing without --yes and stop without a key", async () => {
    const folder = await folderWith({ "a.json": task2("a") });
    const lines: string[] = [];
    await main([], folder, undefined, line => lines.push(line));
    expect(lines.join("\n")).toContain("Nothing was sent");
    await expect(main(["--yes"], folder, undefined, () => {})).rejects.toThrow(/AI_GATEWAY_API_KEY/);
    await expect(main(["--models", "gpt"], folder, undefined, () => {})).rejects.toThrow(/--models/);
    expect(readRows(join(folder, "runs", "results.jsonl"))).toEqual([]);
  });

  it("run on invented answers and make a report, without the stale rows", async () => {
    const folder = await folderWith({ "a.json": task2("a"), "b.json": task2("b") });
    const lines: string[] = [];
    await main(["--fake", "--yes", "--repeat", "3", "--models", "haiku,sonnet"], folder, undefined, line => lines.push(line));
    expect(lines.join("\n")).not.toContain("Invented text");
    const report = await writeReport(folder, true, () => {});
    expect(report.configs).toHaveLength(10);
    expect(report.stale).toBe(0);
    const html = await readFile(join(folder, "runs", "report.html"), "utf8");
    expect(html).toContain("FAKE DATA");

    await writeFile(join(folder, "a.json"), JSON.stringify(task2("changed")));
    const after = await writeReport(folder, true, () => {});
    expect(after.stale).toBeGreaterThan(0);
    expect(after.configs.every(config => !config.complete)).toBe(true);
  });
});
