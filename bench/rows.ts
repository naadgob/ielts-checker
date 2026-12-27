import { appendFileSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import type { ModelKey } from "./models";
import type { Judged, Variant } from "./variants";
import type { CriterionId } from "@/types/review";

/** One request in results.jsonl. */
export type Row = Judged & {
  key: string; essay: string; model: ModelKey; variant: Variant; criterion?: CriterionId; effort: string;
  anchors: boolean; repeat: number; time: string; answeredBy: string | null;
  input: number; output: number; reasoning: number; usd: number; ms: number; attempts: number;
};

// Invented answers never go into the same file as real ones.
export const resultsFile = (folder: string, fake: boolean) =>
  join(folder, "runs", fake ? "results.fake.jsonl" : "results.jsonl");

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
