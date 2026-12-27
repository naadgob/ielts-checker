import type { MyWorkData } from "@/server/student-profile";
import type { EssayEntry } from "@/lib/storage/my-essays";

export type WorkTab = "essays" | "mistakes" | "scores";

/** The tab named in the address. There is no Scores without a check by AI. */
export function tabOf(value: string | null, scores: boolean): WorkTab {
  return value === "mistakes" || value === "scores" && scores ? value : "essays";
}

/** The rows of Mistakes in their order: rules, repeats, Task 1. The first one is what to work on. */
export function mistakeRows({ rules, repeats, taskIssues }: MyWorkData["mistakes"]) {
  return [
    ...rules.map(rule => ({ key: "rule-" + rule.id, title: rule.title, rule })),
    ...repeats.map(repeat => ({ key: "repeat-" + repeat.word, title: "Repeats “" + repeat.word + "”", repeat })),
    ...taskIssues.map(issue => ({ key: "task-" + issue.id, title: issue.title, issue })),
  ];
}

/** "5 started · 3 submitted · 2 reviewed by your teacher", without the parts that are zero. */
export function workSummary(entries: EssayEntry[]) {
  return ([
    [entries.length, "started"],
    [entries.filter(entry => entry.latest).length, "submitted"],
    [entries.filter(entry => entry.latest?.reviewedAt).length, "reviewed by your teacher"],
  ] as const).filter(([count]) => count).map(([count, label]) => count + " " + label).join(" · ");
}

/** The lowest first, marked. With equal bands the usual order stays and nothing is marked. */
export function orderedCriteria<T extends { band: number }>(criteria: T[]) {
  const sorted = [...criteria].sort((a, b) => a.band - b.band);
  const low = sorted[0]?.band;
  const equal = sorted.every(item => item.band === low);
  return sorted.map(item => ({ ...item, lowest: !equal && item.band === low }));
}
