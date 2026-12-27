import { readdir, readFile, writeFile, mkdir } from "node:fs/promises";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { loadEssays } from "./essays";
import { exportPacket } from "./export";
import { folderWith, png, task2 } from "./helpers";
import { importAnswers } from "./import";
import { writeReport } from "./report";
import { readRows, resultsFile } from "./rows";
import { plan, variants } from "./variants";

const marks = { band: 8.5, source: "https://secret.example/marked" };
const essays = () => folderWith({
  "secret-picture.png": png,
  "one.json": { task: 1, question: "Describe.", essay: "First invented text.", picture: "secret-picture.png", ...marks },
  "two.json": task2("two", marks),
});

const answer = JSON.stringify({ evidence: "e", limit: "l", band: 8 });
const ids = ["task", "coherence", "vocabulary", "grammar"];

async function answers(folder: string, files: Record<string, string>) {
  const to = join(folder, "export", "answers", "luna");
  await mkdir(to, { recursive: true });
  for (const [name, text] of Object.entries(files)) await writeFile(join(to, name), text);
}

describe("export", () => {
  it("writes what plan() sends and nothing the people gave", async () => {
    const folder = await essays();
    await exportPacket(folder, () => {});
    await answers(folder, { "keep.json": "{}" });
    await exportPacket(folder, () => {});
    const out = join(folder, "export");
    const names = (await readdir(out, { recursive: true, withFileTypes: true })).filter(item => item.isFile());
    for (const item of names) {
      const text = await readFile(join(item.parentPath, item.name), "utf8");
      for (const secret of ["8.5", "secret.example", "secret-picture"]) expect(item.name + text).not.toContain(secret);
    }
    expect(names.map(item => item.name)).toContain("keep.json");

    const csv = (await readFile(join(out, "requests.csv"), "utf8")).trim().split("\n");
    expect(csv[0]).toBe("request,prompt,essay,picture,schema");
    expect(csv).toHaveLength(1 + 2 * 8);
    expect(csv).toContain("one_split_grammar,prompts/split-task1-grammar.md,essays/one.md,pictures/one.png,schemas/criterion.json");
    const job = plan((await loadEssays(folder)).essays, [], {
      models: ["terra"], variants: [...variants], efforts: ["medium"], anchors: false, repeat: 1,
    }).find(item => item.essay.id === "two" && item.variant === "site")!;
    const body = JSON.parse(job.body);
    expect(await readFile(join(out, "prompts", "site-task2.md"), "utf8")).toBe(body.messages[0].content);
    expect(await readFile(join(out, "essays", "two.md"), "utf8")).toBe(body.messages[1].content);
    expect(await readFile(join(out, "schemas", "site.json"), "utf8"))
      .toBe(JSON.stringify(body.response_format.json_schema.schema));
  });
});

describe("import", () => {
  it("takes good and bad answers once, replaces a changed one and counts no price without usage", async () => {
    const folder = await essays();
    const file = resultsFile(folder, false, true);
    const files: Record<string, string> = { "two_site.json": "{ no", "stray.json": "{}" };
    for (const id of ids) files[`two_split_${id}.json`] = "\uFEFF" + answer;
    files["two_split_task.usage.json"] = "{\"input\":1000000,\"output\":100000}";
    await answers(folder, files);
    const lines: string[] = [];
    await importAnswers(["--models", "luna"], folder, line => lines.push(line));
    expect(lines.join("\n")).toContain("5 taken (1 refused), 0 already there, 11 missing");
    expect(lines.join("\n")).toContain("unknown files, not taken: stray.json");
    const rows = readRows(file);
    expect(rows.find(row => row.criterion === "task")).toMatchObject({ usd: 0.15, reasoning: null, bands: { task: 8 } });
    expect(rows.find(row => row.criterion === "grammar")).toMatchObject({ usd: null, input: null });

    await importAnswers(["--models", "luna"], folder, () => {});
    expect(readRows(file)).toHaveLength(5);
    await answers(folder, { "two_split_grammar.json": answer.replace("8", "6") });
    await importAnswers(["--models", "luna"], folder, () => {});
    expect(readRows(file)).toHaveLength(5);
    expect(readRows(file).find(row => row.criterion === "grammar")!.bands).toEqual({ grammar: 6 });

    const report = await writeReport(folder, false, () => {}, true);
    expect(report.configs.find(config => config.variant === "split")).toMatchObject({ price: null, median: null, issued: 1 });
    expect(await readFile(join(folder, "runs", "report.subscription.html"), "utf8")).toContain("нет данных");
    await expect(importAnswers([], folder, () => {})).rejects.toThrow(/--models/);
  });
});
