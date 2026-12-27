// Takes the answers of export/answers/<model>/ into the results of the subscription run.
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { BenchError, loadEssays } from "./essays";
import { cost, efforts, modelKeys, type ModelKey } from "./models";
import { openResults, readRows, resultsFile, type Row } from "./rows";
import { judge, plan, requestName, variants } from "./variants";

const read = (file: string) => readFileSync(file, "utf8").replace(/^\uFEFF/, "");

function options(args: string[]) {
  let values;
  try {
    ({ values } = parseArgs({ args, options: { models: { type: "string" }, effort: { type: "string" } } }));
  } catch (error) {
    throw new BenchError((error as Error).message);
  }
  const models = [...new Set((values.models ?? "").split(",").map(item => item.trim()).filter(Boolean))] as ModelKey[];
  if (!models.length || models.some(model => !modelKeys.includes(model))) {
    throw new BenchError(`--models: name some of ${modelKeys.join(", ")}.`);
  }
  const effort = values.effort ?? "medium";
  if (!efforts.includes(effort)) throw new BenchError(`--effort: one of ${efforts.join(", ")}.`);
  return { models, effort };
}

export async function importAnswers(args: string[], folder: string, log: (line: string) => void = console.log,
  packet = join(folder, "export"), fold = false) {
  const { models, effort } = options(args);
  const { essays, anchors: examples } = await loadEssays(folder);
  const file = resultsFile(folder, false, true);
  const old = new Map(readRows(file).map(row => [row.key, row]));
  const fresh: Row[] = [];

  for (const model of models) {
    const answers = join(packet, "answers", model);
    let files: string[];
    try {
      files = readdirSync(answers);
    } catch {
      files = [];
    }
    const jobs = plan(essays, fold ? examples : [], {
      models: [model], variants: fold ? ["balanced", "calibrated"] : [...variants], efforts: [effort], anchors: fold, repeat: 1,
    });
    const known = new Set<string>();
    let found = 0;
    let added = 0;
    let refused = 0;
    for (const job of jobs) {
      const name = requestName(job) + (fold ? "_examples" : "");
      known.add(name + ".json").add(name + ".usage.json");
      if (!files.includes(name + ".json")) continue;
      found++;
      const content = read(join(answers, name + ".json"));
      const usageText = files.includes(name + ".usage.json") ? read(join(answers, name + ".usage.json")) : "";
      const source = createHash("sha256").update(content + "\0" + usageText).digest("hex").slice(0, 16);
      if (old.get(job.key)?.source === source) continue;
      let usage: any = {};
      try {
        usage = JSON.parse(usageText || "{}") ?? {};
      } catch {
        log(`${model}/${name}.usage.json is not JSON, taken as no usage.`);
      }
      const count = (value: unknown) => typeof value === "number" && value >= 0 ? value : null;
      const input = count(usage.input);
      const output = count(usage.output);
      const judged = judge(job, { choices: [{ finish_reason: "stop", message: { content } }] });
      fresh.push({
        key: job.key, essay: job.essay.id, model, variant: job.variant, criterion: job.criterion, effort,
        anchors: fold, repeat: 1, time: new Date().toISOString(), answeredBy: null, source,
        input, output, reasoning: count(usage.reasoning),
        usd: input === null || output === null ? null : cost(model, input, output), ms: null, attempts: 1, ...judged,
      });
      added++;
      if (judged.error) refused++;
    }
    log(`${model}: ${added} taken (${refused} refused), ${found - added} already there, ${jobs.length - found} missing.`);
    const unknown = files.filter(name => !known.has(name) && /_examples\./.test(name) === fold);
    if (unknown.length && !fold) log(`${model}: unknown files, not taken: ${unknown.join(", ")}`);
  }

  const replaced = new Set(fresh.filter(row => old.has(row.key)).map(row => row.key));
  if (replaced.size) {
    // A changed answer takes the place of the old one. Not while a run is writing into the same file.
    const kept = readRows(file).filter(row => !replaced.has(row.key));
    writeFileSync(file + ".tmp", kept.map(row => JSON.stringify(row) + "\n").join(""));
    renameSync(file + ".tmp", file);
  }
  if (fresh.length) fresh.forEach(openResults(file));
  log("Report: npm run bench:report -- --subscription");
}

if (import.meta.main) {
  const folder = fileURLToPath(new URL("../graded/", import.meta.url));
  const args = process.argv.slice(2);
  const at = args.indexOf("--from");
  const packet = at < 0 ? join(folder, "export") : args.splice(at, 2)[1]!;
  const all = async () => {
    await importAnswers(args, folder, console.log, packet);
    for (const fold of ["1", "2"]) {
      const from = join(folder, "folds", fold);
      if (existsSync(from)) await importAnswers(args, from, console.log, packet, true);
    }
  };
  await all().catch(error => {
    console.error(error instanceof BenchError ? error.message : `Failed: ${(error as Error).name}`);
    process.exitCode = 1;
  });
}
