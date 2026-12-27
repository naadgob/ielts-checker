import { fileURLToPath } from "node:url";
import { setTimeout as sleep } from "node:timers/promises";
import { parseArgs } from "node:util";
import { BenchError, loadEssays } from "./essays";
import { fakeFetch } from "./fake";
import { cost, efforts, modelKeys, type ModelKey } from "./models";
import { send, StopRun, type Transport } from "./request";
import { openResults, readRows, resultsFile } from "./rows";
import { judge, plan, variants, type Job } from "./variants";

const concurrent = 4;

const done = (file: string) => new Set(readRows(file).filter(row => !row.error).map(row => row.key));

/** Sends what has no good row yet and writes each answer at once. */
export async function runJobs(jobs: readonly Job[], { file, maxUsd, ...transport }: Transport & { file: string; maxUsd: number }) {
  const good = done(file);
  const queue = jobs.filter(job => !good.has(job.key));
  const write = openResults(file);
  const total = { sent: 0, failed: 0, skipped: jobs.length - queue.length, notDone: 0, usd: 0 };
  let next = 0;
  let stop: unknown;
  async function worker() {
    while (!stop && next < queue.length && total.usd < maxUsd) {
      const job = queue[next++]!;
      try {
        const { json, error, attempts, ms } = await send(job.body, transport);
        const data = json as any;
        const input = data?.usage?.prompt_tokens ?? 0;
        const output = data?.usage?.completion_tokens ?? 0;
        const judged = error ? { error, quotes: 0, lost: 0 } : judge(job, data);
        const usd = cost(job.model, input, output);
        write({
          key: job.key, essay: job.essay.id, model: job.model, variant: job.variant, criterion: job.criterion,
          effort: job.effort, anchors: job.anchors, repeat: job.repeat, time: new Date().toISOString(),
          answeredBy: data?.model ?? null, input, output,
          reasoning: data?.usage?.completion_tokens_details?.reasoning_tokens ?? 0, usd, ms, attempts, ...judged,
        });
        total.sent++;
        total.usd += usd;
        if (judged.error) total.failed++;
      } catch (error) {
        stop = error;
      }
    }
  }
  await Promise.all(Array.from({ length: concurrent }, worker));
  if (stop) throw stop;
  total.notDone = queue.length - total.sent;
  return total;
}

/** 3000 tokens in and 2000 out for a whole check, 2000 and 700 for one criterion. */
export const estimate = (job: Job) => cost(job.model, job.criterion ? 2000 : 3000, job.criterion ? 700 : 2000);

function list<T extends string>(value: string | undefined, all: readonly T[], name: string, fallback: readonly T[] = all): T[] {
  if (value === undefined) return [...fallback];
  const chosen = [...new Set(value.split(",").map(item => item.trim()).filter(Boolean))] as T[];
  if (!chosen.length || chosen.some(item => !all.includes(item))) {
    throw new BenchError(`--${name}: use some of ${all.join(", ")}.`);
  }
  return chosen;
}

export function readOptions(args: string[]) {
  let values;
  try {
    ({ values } = parseArgs({ args, options: {
      models: { type: "string" }, variants: { type: "string" }, effort: { type: "string" }, repeat: { type: "string" },
      anchors: { type: "boolean" }, "max-usd": { type: "string" }, yes: { type: "boolean" }, fake: { type: "boolean" },
    } }));
  } catch (error) {
    throw new BenchError((error as Error).message);
  }
  const repeat = Number(values.repeat ?? 1);
  if (!Number.isInteger(repeat) || repeat < 1) throw new BenchError("--repeat: a whole number from 1.");
  const maxUsd = Number(values["max-usd"] ?? 5);
  if (!(maxUsd >= 0)) throw new BenchError("--max-usd: a number of dollars.");
  return {
    models: list<ModelKey>(values.models, modelKeys, "models"),
    variants: list(values.variants, variants, "variants"),
    efforts: list(values.effort, efforts, "effort", ["medium"]),
    anchors: !!values.anchors, repeat, maxUsd, yes: !!values.yes, fake: !!values.fake,
  };
}

export async function main(args: string[], folder: string, key: string | undefined, log: (line: string) => void = console.log) {
  const options = readOptions(args);
  const { essays, anchors } = await loadEssays(folder);
  const jobs = plan(essays, anchors, options);
  const file = resultsFile(folder, options.fake);
  const good = done(file);
  const todo = jobs.filter(job => !good.has(job.key));

  if (options.fake) log("FAKE DATA: invented answers, nothing goes to the network.");
  log(`Essays: ${essays.length}. Requests: ${todo.length} to send, ${jobs.length - todo.length} already done.`);
  for (const model of options.models) {
    const mine = todo.filter(job => job.model === model);
    log(`  ${model.padEnd(7)} ${String(mine.length).padStart(5)} requests, about $${mine.reduce((sum, job) => sum + estimate(job), 0).toFixed(2)}`);
  }
  log(`  total about $${todo.reduce((sum, job) => sum + estimate(job), 0).toFixed(2)}, the limit is $${options.maxUsd}.`);
  if (!options.yes) return log("Nothing was sent. Add --yes to run.");
  if (!options.fake && !key) throw new BenchError("AI_GATEWAY_API_KEY is not set. Put it in .env.local, or try --fake.");

  const transport: Transport = options.fake
    ? { fetch: fakeFetch(), key: "fake", sleep: async () => {} }
    : { fetch, key: key!, sleep };
  const total = await runJobs(jobs, { file, maxUsd: options.maxUsd, ...transport });
  log(`Sent: ${total.sent}, refused: ${total.failed}, not done: ${total.notDone}, spent $${total.usd.toFixed(4)}.`);
  if (total.notDone) log("The limit --max-usd is reached. Run again to do the rest.");
  log(`Report: npm run bench:report${options.fake ? " -- --fake" : ""}`);
}

if (import.meta.main) {
  const folder = fileURLToPath(new URL("../graded/", import.meta.url));
  await main(process.argv.slice(2), folder, process.env.AI_GATEWAY_API_KEY).catch(error => {
    // Only our own messages: an unknown error could carry the request, so the essay.
    console.error(error instanceof BenchError || error instanceof StopRun ? error.message : `Failed: ${(error as Error).name}`
      + ((error as NodeJS.ErrnoException).code ? " " + (error as NodeJS.ErrnoException).code : ""));
    process.exitCode = 1;
  });
}
