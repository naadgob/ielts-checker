import type { TextRange } from "@/types/essay";
import { countWords } from "./words";

export type ParagraphSlot = "intro" | "body-1" | "body-2" | "extra" | "conclusion";
export interface OutlineParagraph extends TextRange {
  slot: ParagraphSlot;
  number: number;
  words: number;
}

const first: readonly ParagraphSlot[] = ["intro", "body-1", "body-2"];

export function getOutline(essay: string): OutlineParagraph[] {
  const ranges: TextRange[] = [];
  let previous: TextRange | undefined;
  for (const line of essay.matchAll(/[^\r\n]+/g)) {
    if (!line[0].trim()) continue;
    const end = line.index + line[0].length;
    if (previous && /^\r?\n$/.test(essay.slice(previous.end, line.index))) {
      previous.end = end;
    } else {
      previous = { start: line.index, end };
      ranges.push(previous);
    }
  }
  return ranges.map(({start, end}, i) => ({
    start, end, number: i + 1,
    words: countWords(essay.slice(start, end)),
    slot: first[i] ?? (i === ranges.length - 1 ? "conclusion" : "extra"),
  }));
}

export function paragraphAt(essay: string, caret: number, outline: OutlineParagraph[]) {
  const index = outline.findIndex(p => caret <= p.end);
  if (index >= 0) return index;
  const last = outline.at(-1);
  if (!last) return 0;
  return outline.length - (/\n[^\S\n]*\n/.test(essay.slice(last.end, caret)) ? 0 : 1);
}

export function activeSlot(essay: string, caret: number): ParagraphSlot {
  const outline = getOutline(essay);
  const i = paragraphAt(essay, caret, outline);
  return outline[i]?.slot ?? first[i] ?? "conclusion";
}
