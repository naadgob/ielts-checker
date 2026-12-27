import { criterionIds, type CriterionId } from "@/types/review";
import type { Human } from "./essays";
import type { Task } from "./prompts";

export type Marked = { id: string; task: Task; human: Human };
/** One usable check of one essay: all its requests succeeded. */
export type Check = { band: number; criteria: Partial<Record<CriterionId, number>> };
export type Checks = Map<string, Check[]>;

export const mean = (list: readonly number[]) => list.length ? list.reduce((sum, item) => sum + item, 0) / list.length : null;
export const round = (band: number) => Math.round(band * 2) / 2;

export function median(list: readonly number[]) {
  if (!list.length) return null;
  const sorted = [...list].sort((a, b) => a - b);
  const half = sorted.length >> 1;
  return sorted.length % 2 ? sorted[half]! : (sorted[half - 1]! + sorted[half]!) / 2;
}

/** 95% interval of the mean, by drawing the essays again and again. A fixed seed: the same report every time. */
export function interval(values: readonly number[], samples = 2000): [number, number] | null {
  if (values.length < 2) return null;
  let state = 1;
  const random = () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const means = Array.from({ length: samples }, () =>
    mean(values.map(() => values[Math.floor(random() * values.length)]!))!).sort((a, b) => a - b);
  return [means[Math.floor(samples * 0.025)]!, means[Math.ceil(samples * 0.975) - 1]!];
}

export const buckets = [
  { name: "до 5.5", has: (band: number) => band <= 5.5 },
  { name: "6–6.5", has: (band: number) => band === 6 || band === 6.5 },
  { name: "от 7", has: (band: number) => band >= 7 },
];

/** Every number of one configuration. Runs are averaged inside an essay first, then essays. */
export function measure(essays: readonly Marked[], checks: Checks) {
  const scored = essays.flatMap(essay => {
    const runs = checks.get(essay.id);
    if (!runs?.length) return [];
    const bands = runs.map(run => run.band);
    const human = essay.human.band;
    return [{
      ...essay, runs, bands,
      error: mean(bands.map(band => Math.abs(band - human)))!,
      signed: mean(bands.map(band => band - human))!,
      share: (fits: (error: number) => boolean) => mean(bands.map(band => fits(Math.abs(band - human)) ? 1 : 0))!,
    }];
  });
  type Scored = (typeof scored)[number];
  const over = (list: Scored[], value: (essay: Scored) => number) => mean(list.map(value));

  // Each essay is corrected by the bias of the other essays of its task, never its own.
  const corrected = scored.map(essay => {
    const others = scored.filter(other => other.task === essay.task && other.id !== essay.id);
    if (others.length < 2) return null;
    const shift = mean(others.map(other => other.signed))!;
    return mean(essay.bands.map(band => Math.abs(round(Math.min(9, Math.max(1, band - shift))) - essay.human.band)))!;
  });

  const repeated = scored.some(essay => essay.runs.length > 1);
  const criteria = criterionIds.flatMap(id => {
    const marked = scored.filter(essay => essay.human.criteria);
    if (!marked.length) return [];
    const signed = (essay: Scored) => essay.runs.map(run => run.criteria[id]! - essay.human.criteria![id]);
    return [{ id, error: over(marked, essay => mean(signed(essay).map(Math.abs))!)!, bias: over(marked, essay => mean(signed(essay))!)! }];
  });

  return {
    scored: scored.length,
    errors: new Map(scored.map(essay => [essay.id, essay.error])),
    error: over(scored, essay => essay.error),
    task1: over(scored.filter(essay => essay.task === 1), essay => essay.error),
    task2: over(scored.filter(essay => essay.task === 2), essay => essay.error),
    bias: over(scored, essay => essay.signed),
    biases: buckets.map(bucket => over(scored.filter(essay => bucket.has(essay.human.band)), essay => essay.signed)),
    half: over(scored, essay => essay.share(error => error <= 0.5)),
    exact: over(scored, essay => essay.share(error => error === 0)),
    big: over(scored, essay => essay.share(error => error >= 1)),
    interval: interval(scored.map(essay => essay.error)),
    corrected: corrected.length && corrected.every(error => error !== null) ? mean(corrected as number[]) : null,
    averaged: repeated ? over(scored, essay => Math.abs(round(mean(essay.bands)!) - essay.human.band)) : null,
    spread: mean(scored.filter(essay => essay.runs.length > 1)
      .map(essay => Math.max(...essay.bands) - Math.min(...essay.bands))),
    criteria,
  };
}

export type Errors = Map<string, number>;

/** Is "other" worse than "best" on the same essays? Only when the whole interval of the difference is above zero. */
export function compare(best: Errors, other: Errors) {
  const differences = [...best].map(([id, error]) => other.get(id)! - error);
  const range = interval(differences);
  // 1e-9: a zero that the floating point made a hair positive is not "above zero".
  return { difference: mean(differences)!, interval: range, worse: !!range && range[0] > 1e-9 };
}

/**
 * The error of a model after its variant was picked: for each essay the variant that is best on the other essays
 * is taken, and its error on this one is counted. All variants must have the same essays.
 */
export function honestError(variants: readonly Errors[]): number | null {
  const ids = [...(variants[0]?.keys() ?? [])];
  if (ids.length < 2) return null;
  return mean(ids.map(id => {
    const onOthers = variants.map(errors => mean(ids.filter(other => other !== id).map(other => errors.get(other)!))!);
    return variants[onOthers.indexOf(Math.min(...onOthers))]!.get(id)!;
  }));
}
