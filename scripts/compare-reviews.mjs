// Compares the AI bands with the teacher's on essays in a folder. Each essay is a paid request.
// node --env-file=.env.local scripts/compare-reviews.mjs <folder> [--yes]
import { existsSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import { registerHooks } from "node:module";
import { join } from "node:path";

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

const args = process.argv.slice(2);
const folder = args.find(arg => !arg.startsWith("--"));
if (!folder) stop("Use: node --env-file=.env.local scripts/compare-reviews.mjs <folder> [--yes]");

const { criterionIds } = await import("@/types/review");
const { overallBand } = await import("@/server/review/build");
const { reviewEssay } = await import("@/server/review/index");
const { aiSource, createClient } = await import("@/server/review/ai");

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
  const bands = criterionIds.every(id => Number.isInteger(data.criteria?.[id]) && data.criteria[id] >= 1 && data.criteria[id] <= 9);
  if (typeof data.question !== "string" || typeof data.essay !== "string" || !bands) {
    stop(name + ": needs question, essay and criteria { " + criterionIds.join(", ") + " } with whole bands 1-9.");
  }
  essays.push({ name, ...data });
}
if (!essays.length) stop("No .json files in " + folder);

console.log(`Essays: ${essays.length}. Each one is a paid request.`);
if (!args.includes("--yes")) stop("Nothing was sent. Add --yes to run.");
if (!process.env.ANTHROPIC_API_KEY) stop("ANTHROPIC_API_KEY is not set.");

const columns = [...criterionIds, "overall"];
const client = createClient(process.env.ANTHROPIC_API_KEY);
const differences = Object.fromEntries(columns.map(column => [column, []]));
const rows = [];
for (const { name, question, essay, criteria } of essays) {
  const result = await reviewEssay({ questionId: name, question, essay }, aiSource(client), new Date());
  if (!result.ok) {
    console.log(`${name}: no result (${result.reason})`);
    continue;
  }
  const teacher = { ...criteria, overall: overallBand(Object.fromEntries(criterionIds.map(id => [id, { band: criteria[id] }]))) };
  for (const column of columns) {
    const ai = column === "overall" ? result.review.band : result.review.criteria[column].band;
    const difference = ai - teacher[column];
    differences[column].push(difference);
    rows.push({ essay: name, criterion: column, teacher: teacher[column], ai, difference });
  }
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
console.log(`Compared: ${differences.overall.length} of ${essays.length}.`);

function stop(message) {
  console.error(message);
  process.exit(1);
}
