import { describe, expect, it } from "vitest";
import { getTasks, getTopics } from "@/lib/content";
import { emptyDraft } from "@/lib/storage";
import type { Review } from "@/types/review";
import { countMistakes, countScores, daysWithoutWork, distinctMarks, orderStudents, parseProfileItems, stepName, workStatus } from "./student-profile";
import type { WorkRow } from "./teacher-works";

const date = "2026-12-27T12:00:00Z";
function review(questionId: string, band: number, day: number, source: Review["source"] = "ai"): Review {
  const criterion = { band: 6, good: null, improve: null };
  return {
    questionId, band, source, createdAt: new Date(Date.UTC(2026, 11, day)).toISOString(),
    essay: "Original essay.", question: "", next: "", corrections: [],
    criteria: { task: criterion, coherence: criterion, vocabulary: criterion, grammar: criterion },
  };
}

describe("scores", () => {
  it("averages both tasks, rounds ties up to a half band and leaves out the sample", () => {
    const a = review("task1-museums", 6, 1), b = review("crime-1", 6.5, 3);
    b.criteria = { ...b.criteria, grammar: { ...b.criteria.grammar, band: 5 } };
    const scores = countScores([b, review("crime-2", 9, 4, "sample"), a], new Map([["task1-museums", "Edited."]]));
    expect(scores).toMatchObject({ band: 6.5,
      checks: [{ review: b, changed: false }, { review: a, changed: true }],
      byTask: [{ task: 2, band: 6.5, count: 1 }, { task: 1, band: 6, count: 1 }],
      criteria: [{ band: 6 }, { band: 6 }, { band: 6 }, { band: 5.5 }] });
  });

  it("has no score when the only check is a sample or there are no checks", () => {
    expect(countScores([review("crime-1", 6, 1, "sample")], new Map())).toBeNull();
    expect(countScores([], new Map())).toBeNull();
  });
});

describe("mistakes", () => {
  function essay(questionId: string, text: string, prompt?: string) {
    const work = { questionId, title: questionId, date };
    return { work, essay: text, question: prompt === undefined ? undefined : { title: questionId, prompt, label: "" } };
  }

  it("ranks by essays before appearances and preserves the sentence with the mark", () => {
    const { rules, analyzed } = countMistakes([
      essay("first", "He go to school. I dont know. I dont agree. I dont mind.", ""),
      essay("second", "People is careful. We should to stop.", ""),
      essay("third", "There are no errors in this essay.", ""),
    ]);
    expect(analyzed).toBe(3);
    expect(rules.map(rule => [rule.id, rule.essays, rule.examples.length])).toEqual([
      ["subject-verb", 2, 2], ["apostrophe", 1, 3], ["modal", 1, 1],
    ]);
    expect(rules[0]?.examples[0]).toMatchObject({ before: "", mark: "He go", after: " to school." });
  });

  it("orders equal essay counts by appearances and excludes question words and removed questions from repeats", () => {
    const { rules, repeats } = countMistakes([
      essay("first", "He go. I dont know. I dont mind. Crime crime crime. Society society society. Money money money.", "Crime"),
      essay("second", "Crime crime crime. Society society society.", "Crime"),
      essay("removed", "Money money money."),
    ]);
    expect(rules.map(rule => rule.id)).toEqual(["apostrophe", "subject-verb"]);
    expect(repeats.map(repeat => [repeat.word, repeat.uses.length])).toEqual([["society", 2]]);
  });

  it("counts only nonempty essays and applies the Task 1 checks to charts", () => {
    const chart = essay("task1-chart", "The chart begins in 2001. In my opinion it is nice.", "Chart");
    expect(countMistakes([{ ...chart, question: { ...chart.question!, kind: "bar" } }, essay("blank", "   ")])).toMatchObject({
      analyzed: 1, task1Count: 1, taskIssues: [{ title: "No overview" }, { title: "No exact numbers" }, { title: "Gives an opinion" }],
    });
    expect(countMistakes([essay("blank", "   ")])).toMatchObject({ analyzed: 0, rules: [] });
  });
});

it("assigns each work to one status with the appropriate Task 1 or Task 2 minimum", () => {
  const make = (questionId: string, words: number, erased = false): WorkRow =>
    ({ questionId, words, essay: words > 0, erased, step: "Plan", updatedAt: date });
  expect([make("task1-museums", 150), make("task1-museums", 149), make("crime-1", 249), make("crime-1", 250),
    make("crime-2", 0), make("crime-3", 0, true)].map(workStatus))
    .toEqual(["finished", "short", "short", "finished", "unwritten", "unwritten"]);
});

it("names the step as the student sees it and shows a repeated mark once", () => {
  const at = (questionId: string, step: WorkRow["step"]) =>
    stepName({ questionId, words: 0, essay: false, step, updatedAt: date });
  expect([at("task1-museums", "Ideas"), at("crime-1", "Ideas"), at("crime-1", "Question")]).toEqual(["Details", "Ideas", "Question"]);
  expect(distinctMarks(["He go", "People is", "he go"])).toEqual(["He go", "People is"]);
});

it("skips corrupt rows, keeps valid essays and rejects examples", () => {
  const row = (kind: string, key: string, value: unknown) => ({ kind, key, value, version: 1, updated_at: new Date(date) });
  const draft = { ...emptyDraft("crime-1", new Date(date)), essay: "A text.", updatedAt: "invalid" };
  const items = parseProfileItems([row("draft", "crime-1", draft), row("draft", "wrong-key", draft),
    row("review", "bad", {}), row("draft", "bad", {}), row("review", "sample", review("sample", 6, 1, "sample"))]);
  expect(items).toEqual({ drafts: new Map([["crime-1", "A text."]]), reviews: [] });
});

it("puts students with at least seven full days first and sorts the remaining students alphabetically", () => {
  const now = Date.parse(date);
  const at = (days: number) => new Date(now - days * 86_400_000).toISOString();
  expect(daysWithoutWork(at(7 - 1 / 86400), now)).toBe(6);
  expect(daysWithoutWork(at(7), now)).toBe(7);
  const student = (name: string, days?: number) => ({ name, work: { essays: 1, last: days === undefined ? null : at(days) } });
  expect(orderStudents([student("Zoe", 12), student("Bob", 6), student("Anna"), student("Mia", 7)], now)
    .map(({ name, days }) => [name, days])).toEqual([["Zoe", 12], ["Mia", 7], ["Anna", null], ["Bob", 6]]);
});

it("has no question ids that shadow the three profile routes", () => {
  const ids = [...getTasks(), ...getTopics().flatMap(topic => topic.questions)].map(({ id }) => id);
  for (const route of ["scores", "mistakes", "essays", "submitted"]) expect(ids).not.toContain(route);
});
