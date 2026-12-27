import type { Task1Kind } from "@/types/content";
import type { TextRange } from "@/types/essay";
import { getParagraphs } from "./outline";

export type Task1Check = {
  id: "overview" | "numbers" | "opinion";
  name: string;
  ok: boolean;
  /** The words that the answer is about, if something was found. */
  range: TextRange | null;
  hint: string;
};

const overview = /\b(?:overall|in\s+general|it\s+is\s+clear|the\s+most\s+noticeable)\b/i;
const opinion = /\b(?:i\s+think|in\s+my\s+opinion|i\s+believe|in\s+my\s+view|people\s+should)\b/i;

function find(essay: string, pattern: RegExp, from = 0): TextRange | null {
  const match = pattern.exec(essay.slice(from));
  return match && { start: from + match.index, end: from + match.index + match[0].length };
}

/** Numbers in digits. A year says when, not how much, so it does not count. */
function findNumber(essay: string): TextRange | null {
  for (const match of essay.matchAll(/\d+(?:[.,]\d+)*/g)) {
    if (!/^(?:19|20)\d\d$/.test(match[0])) return { start: match.index, end: match.index + match[0].length };
  }
  return null;
}

/** Simple hints without AI. They are not a score, and "ok" does not mean that the text is right. */
export function task1Checks(essay: string, kind: Task1Kind): Task1Check[] {
  const second = getParagraphs(essay)[1];
  const first = second ? find(essay, overview, second.start) : null;
  const number = findNumber(essay);
  const view = find(essay, opinion);
  const checks: Task1Check[] = [
    { id: "overview", name: "Overview", ok: !!first, range: first,
      hint: "We did not find an overview. If you have one, start it with: Overall, …" },
    { id: "numbers", name: "Numbers", ok: !!number, range: number,
      hint: "Use exact numbers from the chart in your details." },
    { id: "opinion", name: "Opinion", ok: !view, range: view,
      hint: "Describe only what you see. Do not give your opinion or reasons." },
  ];
  // A map and a process have no numbers to use.
  return kind === "map" || kind === "process" ? checks.filter(check => check.id !== "numbers") : checks;
}
