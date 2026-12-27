import { appendFileSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import type { ModelKey } from "./models";
import type { Judged, Variant } from "./variants";
import type { CriterionId } from "@/types/review";

/** One request in results.jsonl. */
export type Row = Judged & {
  key: string; essay: string; model: ModelKey; variant: Variant; criterion?: CriterionId; effort: string;
  anchors: boolean; repeat: number; time: string; answeredBy: string | null;
  // null: an imported answer with no usage, or no time.
  input: number | null; output: number | null; reasoning: number | null; usd: number | null; ms: number | null;
  attempts: number;
  /** Hash of the imported files. */
  source?: string;
};

// Invented answers and subscription ones never go into the same file as the paid ones.
export const resultsFile = (folder: string, fake: boolean, subscription = false) =>
  join(folder, "runs", `results${fake ? ".fake" : subscription ? ".subscription" : ""}.jsonl`);

function text(file: string) {
  try {
    return readFileSync(file, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return "";
    throw error;
  }
}

export function readRows(file: string): Row[] {
  return text(file).split("\n").flatMap(line => {
    try {
      return line ? [JSON.parse(line) as Row] : [];
    } catch {
      return []; // A line cut off by a killed run.
    }
  });
}

export function openResults(file: string) {
  mkdirSync(dirname(file), { recursive: true });
  const before = text(file);
  if (before && !before.endsWith("\n")) appendFileSync(file, "\n");
  return (row: Row) => appendFileSync(file, JSON.stringify(row) + "\n");
}
