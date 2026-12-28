// Runs the real AI check on essays in a folder: bands next to the teacher's, seconds, tokens, price. Each request is paid.
// node --env-file=.env.local scripts/compare-reviews.mjs <folder> [--analysis] [--limit N] [--yes]
import { existsSync } from "node:fs";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { registerHooks } from "node:module";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

// Dollars per million tokens, 2026-12-28. Change them together with the models in src/server/review/.
const prices = { bands: { input: 2, output: 10 }, analysis: { input: 1, output: 5 } };
const usage = "Use: node --env-file=.env.local scripts/compare-reviews.mjs <folder> [--analysis] [--limit N] [--yes]";

// Node runs TypeScript itself, but does not know "@/" or imports without ".ts".
const src = new URL("../src/", import.meta.url);
registerHooks({
  resolve(specifier, context, next) {
    const path = specifier.startsWith("@/") ? new URL(specifier.slice(2), src)
      : specifier.startsWith(".") && context.parentURL?.startsWith(src.href) ? new URL(specifier, context.parentURL) : null;
    const file = path && [".ts", "/index.ts"].map(end => path.href + end).find(href => existsSync(new URL(href)));
    return file ? { url: file, format: "module-typescript", shortCircuit: true } : next(specifier, context);
  },
});

const { folder, analysis, limit, yes } = readArgs();
// The content is read from the project folder, wherever the script was started.
process.chdir(fileURLToPath(new URL("..", import.meta.url)));

const { criterionIds } = await import("@/types/review");
const { buildAnalysis, overallBand } = await import("@/server/review/build");
const { reviewEssay } = await import("@/server/review/index");
const { aiSource, createClient } = await import("@/server/review/ai");
const { analysisSource, TimedOut } = await import("@/server/review/analysis");
const { visualText } = await import("@/server/review/visual-text");
const { getTasks } = await import("@/lib/content");
const { taskPrompt } = await import("@/lib/taskText");

// All files are read before the first request: a mistake must not cost money.
const essays = [];
const files = await readdir(folder).catch(() => stop("Cannot read the folder " + folder));
for (const name of files.filter(name => name.endsWith(".json")).sort()) {
  let data;
  try {
    data = JSON.parse(await readFile(join(folder, name), "utf8"));
  } catch {
    stop(name + ": this is not JSON.");
  }
  const { question, taskId, essay, criteria } = data ?? {};
  if (typeof essay !== "string") stop(name + ": needs essay.");
  if ((question === undefined) === (taskId === undefined)) stop(name + ": needs question (Task 2) or taskId (Task 1), not both.");
  if (question !== undefined && typeof question !== "string") stop(name + ": question must be text.");
  if (criteria !== undefined && !criterionIds.every(id => Number.isInteger(criteria?.[id]) && criteria[id] >= 1 && criteria[id] <= 9)) {
    stop(name + ": criteria needs { " + criterionIds.join(", ") + " } with whole bands 1-9.");
  }
  const task = taskId === undefined ? undefined : getTasks().find(task => task.id === taskId);
  if (taskId !== undefined && !task) stop(name + ": there is no Task 1 task with this taskId in content/task1.");
  // The same input as in src/app/api/review/route.ts.
  essays.push({ name, criteria, input: task ? { question: taskPrompt(task), essay, data: visualText(task) } : { question, essay } });
}
if (!essays.length) stop("No .json files in " + folder);

const found = essays.length;
essays.splice(limit);
console.log(`Essays: ${essays.length} of ${found}. Paid requests for each: ${analysis ? "2, bands and analysis" : "1, bands"}.`);
if (!yes) stop("Nothing was sent. Add --yes to run.");
if (!process.env.ANTHROPIC_API_KEY) stop("ANTHROPIC_API_KEY is not set.");
if (analysis && !process.env.OPENAI_API_KEY) stop("OPENAI_API_KEY is not set.");
const out = join(folder, "out");
// Before the first request: an answer that cannot be saved is paid for too.
if (analysis) await mkdir(out, { recursive: true });

const columns = [...criterionIds, "overall"];
const client = createClient(process.env.ANTHROPIC_API_KEY);
const differences = Object.fromEntries(columns.map(column => [column, []]));
const rows = [], requests = [];
let compared = 0, unknownPrice = false;
for (const { name, criteria, input } of essays) {
  const step = measure(name, "bands");
  const result = await reviewEssay({ questionId: name, ...input }, aiSource(client, step.spent), new Date());
  step.end(result.ok ? "ok" : result.reason);
  if (!result.ok) {
    console.log(`${name}: no result (${result.reason})`);
    continue;
  }
  const { band, bands } = result.review;
  console.log(`${name}: band ${band}`);
  if (criteria) {
    compared++;
    const teacher = { ...criteria, overall: overallBand(Object.fromEntries(criterionIds.map(id => [id, { band: criteria[id] }]))) };
    for (const column of columns) {
      const ai = column === "overall" ? band : bands[column];
      const difference = ai - teacher[column];
      differences[column].push(difference);
      rows.push({ essay: name, criterion: column, teacher: teacher[column], ai, difference });
    }
  }
  if (analysis) await analyse(name, input, band, bands);
}

if (rows.length) {
  console.table(rows);
  console.table(Object.fromEntries(columns.map(column => {
    const list = differences[column];
    return [column, {
      "mean difference": +(list.reduce((sum, item) => sum + Math.abs(item), 0) / list.length).toFixed(2),
      "within 1": Math.round(100 * list.filter(item => Math.abs(item) <= 1).length / list.length) + "%",
    }];
  })));
}
console.log(`Compared with the teacher: ${compared} of ${essays.length}.`);

console.table(requests.map(({ seconds, price, ...request }) => ({ ...request, seconds: +seconds.toFixed(1), "price, $": +price.toFixed(4) })));
for (const step of Object.keys(prices)) {
  const seconds = requests.filter(request => request.step === step).map(request => request.seconds).sort((a, b) => a - b);
  if (!seconds.length) continue;
  const middle = seconds.length / 2;
  const median = (seconds[Math.ceil(middle) - 1] + seconds[Math.floor(middle)]) / 2;
  console.log(`Seconds, ${step}: median ${median.toFixed(1)}, longest ${seconds.at(-1).toFixed(1)}.`);
}
console.log(`Total price: $${requests.reduce((sum, { price }) => sum + price, 0).toFixed(4)}`
  + (unknownPrice ? ", plus requests that ended without a token count: see the provider's usage page." : "."));
if (analysis) console.log("Full answers: " + out);

/** Seconds and paid tokens of one step. */
function measure(essay, step) {
  const start = performance.now();
  let tokens;
  return {
    spent: value => { tokens = value; },
    end(result, more) {
      const { input_tokens: input = 0, output_tokens: output = 0 } = tokens ?? {};
      // Nothing is sent for an essay of a wrong length.
      if (!tokens && !result.startsWith("too-")) unknownPrice = true;
      requests.push({ essay, step, result, seconds: (performance.now() - start) / 1000, input, output,
        price: (input * prices[step].input + output * prices[step].output) / 1e6, ...more });
    },
  };
}

async function analyse(name, input, band, bands) {
  const step = measure(name, "analysis");
  let raw;
  try {
    // The model's own bands, as on the site.
    raw = await analysisSource(process.env.OPENAI_API_KEY)({ ...input, bands }, step.spent);
  } catch (error) {
    step.end(error instanceof TimedOut ? "timeout" : "unavailable");
    return;
  }
  const ready = buildAnalysis(input.essay, raw);
  step.end(ready ? "ok" : "bad-answer", {
    corrections: Array.isArray(raw?.corrections) ? raw.corrections.length : 0, shown: ready?.corrections.length ?? 0,
  });
  // With the raw answer: it shows what the quote check threw away.
  await writeFile(join(out, name), JSON.stringify({ ...input, band, bands, analysis: ready, raw }, null, 2))
    .catch(() => console.log(`${name}: the answer could not be saved.`));
}

function readArgs() {
  let parsed;
  try {
    parsed = parseArgs({ allowPositionals: true, options: {
      analysis: { type: "boolean" }, limit: { type: "string" }, yes: { type: "boolean" },
    } });
  } catch {
    stop(usage);
  }
  const { values, positionals } = parsed;
  if (positionals.length !== 1) stop(usage);
  if (values.limit !== undefined && !/^[1-9]\d*$/.test(values.limit)) stop("--limit needs a whole number from 1.");
  return { ...values, folder: resolve(positionals[0]), limit: values.limit ? Number(values.limit) : Infinity };
}

function stop(message) {
  console.error(message);
  process.exit(1);
}
