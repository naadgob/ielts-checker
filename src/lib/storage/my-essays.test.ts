import { describe, expect, it } from "vitest";
import type { Draft } from "@/types/draft";
import type { Submission } from "@/types/submission";
import { emptyDraft } from "./index";
import { myEssays, type EssayQuestion } from "./my-essays";
import { canStartAttempt, newAttempt } from "./new-attempt";

const now = new Date("2026-12-27T15:00:00Z");
const words = (count: number) => Array.from({ length: count }, () => "word").join(" ");
const draft = (questionId: string, essay = "", at = now): Draft => ({ ...emptyDraft(questionId, at), essay });
const snapshot = (questionId: string, patch: Partial<Submission> = {}): Submission => ({
  id: "snapshot", questionId, topic: "Crime", question: "The original prompt?",
  essay: "My submitted essay.", submittedAt: now.toISOString(), reviewedAt: null, ...patch,
});
const questions: EssayQuestion[] = ["crime-1", "crime-2", "task1-test"]
  .map(questionId => ({ questionId, topic: "Crime", prompt: "A question?" }));
const row = (drafts: Draft[], submissions: Submission[] = []) => {
  const rows = myEssays(drafts, submissions, questions);
  expect(rows).toHaveLength(1);
  return rows[0]!;
};

it.each([["task1-test", 20], ["crime-1", 40]] as const)(
  "starts %s from full time and preserves the rest of the draft", (questionId, minutes) => {
    const old = emptyDraft(questionId, now);
    const saved = snapshot(questionId);
    old.essay = saved.essay;
    old.analysis.subject = "Subject";
    old.ideaNotes.first = "First idea";
    old.plan.introduction.paraphrase = "My introduction";
    old.timer = { remainingMs: 1, startedAt: now.getTime() };
    expect(newAttempt(old, saved)).toEqual({ ...old, essay: "", timer: { remainingMs: minutes * 60_000, startedAt: null } });
    expect(old.essay).toBe(saved.essay);
  });

it("requires the current text to match the last submission before offering or resetting", () => {
  const old = { ...emptyDraft("crime-1", now), essay: "Unsaved changes." };
  expect(canStartAttempt(old.essay, snapshot("crime-1"))).toBe(false);
  expect(canStartAttempt(old.essay, null)).toBe(false);
  expect(newAttempt(old, snapshot("crime-1"))).toBe(old);
  expect(newAttempt(old, snapshot("other", { essay: old.essay }))).toBe(old);
  expect(canStartAttempt("My submitted essay.\0", snapshot("crime-1"))).toBe(true);
});

describe("the groups", () => {
  it("has no essay yet: stopped at a step", () => {
    const ideas = draft("crime-1");
    ideas.ideaNotes.first = "An idea";
    expect(row([ideas])).toMatchObject({ kind: "empty", group: "unfinished", stepName: "Ideas", resumeHref: "/practice/crime-1/ideas" });
    const details = { ...ideas, questionId: "task1-test" };
    expect(row([details])).toMatchObject({ kind: "empty", stepName: "Details", title: "Task 1: Crime" });
  });

  it("is short below the norm of its task, and ready from the norm", () => {
    expect(row([draft("crime-1", words(249))])).toMatchObject({ kind: "short", group: "unfinished", words: 249, target: 250 });
    expect(row([draft("crime-1", words(250))])).toMatchObject({ kind: "ready", group: "unfinished" });
    expect(row([draft("task1-test", words(149))])).toMatchObject({ kind: "short", target: 150 });
    expect(row([draft("task1-test", words(150))])).toMatchObject({ kind: "ready", group: "unfinished" });
  });

  it("is unfinished again when changed after submission", () => {
    expect(row([draft("crime-1", "My submitted essay. More.")], [snapshot("crime-1")]))
      .toMatchObject({ kind: "changed", group: "unfinished", submissions: [snapshot("crime-1")] });
  });

  it("keeps the submissions of a new attempt with an empty essay", () => {
    expect(row([draft("crime-1")], [snapshot("crime-1")]))
      .toMatchObject({ kind: "new-attempt", group: "unfinished", words: 0, submissions: [snapshot("crime-1")] });
  });

  it("is submitted when the text matches the last submission or there is no draft", () => {
    const older = snapshot("crime-1", { id: "older", essay: "An older one.", submittedAt: "2026-12-26T15:00:00Z" });
    const matching = row([draft("crime-1", "My submitted essay.")], [older, snapshot("crime-1")]);
    expect(matching).toMatchObject({ kind: "submitted", group: "submitted", words: 3 });
    expect(matching.submissions).toHaveLength(2);
    const bare = row([], [snapshot("crime-1")]);
    expect(bare).toMatchObject({ kind: "submitted", group: "submitted", words: 3, draft: undefined });
  });

  it("keeps a removed question only if something was submitted, and never as unfinished", () => {
    const work = snapshot("removed", { id: "recent", reviewedAt: now.toISOString() });
    const older = snapshot("removed", { id: "older", submittedAt: "2026-12-26T15:00:00Z", question: "First prompt?" });
    expect(row([draft("removed", "Changed since.")], [older, work])).toMatchObject({
      kind: "removed", group: "submitted", prompt: "The original prompt?", latest: work, submissions: [work, older],
    });
    expect(myEssays([draft("gone", "Never submitted.")], [], questions)).toEqual([]);
  });

  it("puts each question in one row, the latest work first", () => {
    const next = new Date(now.getTime() + 60_000);
    const rows = myEssays([draft("crime-1", "An unfinished essay."), draft("crime-2", "", next)],
      [snapshot("crime-1"), snapshot("task1-test", { submittedAt: "2026-12-25T15:00:00Z" })], questions);
    expect(rows.map(({ questionId, group }) => [questionId, group]))
      .toEqual([["crime-2", "unfinished"], ["crime-1", "unfinished"], ["task1-test", "submitted"]]);
  });
});
