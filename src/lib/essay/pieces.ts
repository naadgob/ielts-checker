import type { TextIssue, TextRange } from "@/types/essay";
import { shapes } from "@/lib/plan/shape";
import type { Task } from "@/lib/tasks";
import { getOutline } from "./outline";

export type EssayPiece = TextRange & { issue: number | null; phrase: boolean };

export function numberedIssues(issues: readonly TextIssue[]) {
  const ordered = [...issues].sort((a, b) => a.start - b.start);
  const kept: TextIssue[] = [];
  for (const issue of ordered) {
    if (issue.start >= (kept.at(-1)?.end ?? 0)) kept.push(issue);
  }
  return kept;
}

export function splitEssay(essay: string, issues: readonly TextIssue[], phraseRanges: readonly TextRange[], task: Task) {
  const numbered = numberedIssues(issues);
  return getOutline(essay, task).map(paragraph => {
    const { start, end, slot, number } = paragraph;
    const boundaries = new Set([start, end]);
    for (const range of [...numbered, ...phraseRanges]) {
      if (range.start > start && range.start < end) boundaries.add(range.start);
      if (range.end > start && range.end < end) boundaries.add(range.end);
    }
    const ordered = [...boundaries].sort((a, b) => a - b);
    const pieces = ordered.slice(0, -1).map((from, index): EssayPiece => {
      const issue = numbered.findIndex(range => range.start <= from && from < range.end);
      const phrase = phraseRanges.some(range => range.start <= from && from < range.end);
      return { start: from, end: ordered[index + 1]!, issue: issue === -1 ? null : issue + 1, phrase };
    });
    return { ...paragraph, label: slot === "extra" ? "Paragraph " + number : shapes[task].short[slot], pieces };
  });
}
