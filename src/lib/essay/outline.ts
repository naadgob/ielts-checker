import { shapes } from "@/lib/plan/shape";
import type { Task } from "@/lib/tasks";
import type { TextRange } from "@/types/essay";
import { countWords } from "./words";

export type ParagraphSlot = "intro" | "body-1" | "body-2" | "extra" | "conclusion";
export interface OutlineParagraph extends TextRange {
  slot: ParagraphSlot;
  number: number;
  words: number;
}

/** The paragraphs with a fixed place from the start, and the one that always comes last. */
function places(task: Task) {
  const { slots, last } = shapes[task];
  return { first: last ? slots.filter(slot => slot !== last) : slots, last };
}

/** Every line with text in it. */
export function getParagraphs(essay: string) {
  const ranges: TextRange[] = [];
  for (const line of essay.matchAll(/[^\r\n]+/g)) {
    if (line[0].trim()) ranges.push({ start: line.index, end: line.index + line[0].length });
  }
  return ranges.map(({start, end}, i) => ({ start, end, number: i + 1, words: countWords(essay.slice(start, end)) }));
}

export function getOutline(essay: string, task: Task): OutlineParagraph[] {
  const { first, last } = places(task);
  return getParagraphs(essay).map((paragraph, i, all) => ({
    ...paragraph,
    slot: first[i] ?? (last && i === all.length - 1 ? last : "extra"),
  }));
}

export function paragraphAt(essay: string, caret: number, outline: readonly TextRange[]) {
  const index = outline.findIndex(p => caret <= p.end);
  if (index >= 0) return index;
  const last = outline.at(-1);
  if (!last) return 0;
  return outline.length - (essay.slice(last.end, caret).includes("\n") ? 0 : 1);
}

export function activeSlot(essay: string, caret: number, task: Task): ParagraphSlot {
  const { first, last } = places(task);
  const outline = getOutline(essay, task);
  const i = paragraphAt(essay, caret, outline);
  return outline[i]?.slot ?? first[i] ?? last ?? "extra";
}
