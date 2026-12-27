import { expect, it } from "vitest";
import type { Submission } from "@/types/submission";
import { emptyDraft } from "./index";
import { myEssays } from "./my-essays";
import { canStartAttempt, newAttempt } from "./new-attempt";

const now = new Date("2026-12-27T15:00:00Z");
const snapshot = (questionId: string, patch: Partial<Submission> = {}): Submission => ({
  id: "snapshot", questionId, topic: "Crime", question: "The original prompt?",
  essay: "My submitted essay.", submittedAt: now.toISOString(), reviewedAt: null, ...patch,
});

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

it("sorts by recent activity and links started drafts using their saved step", () => {
  const next = new Date(now.getTime() + 60_000);
  const crime = { ...emptyDraft("crime-1", now), essay: "An unfinished essay." };
  const school = emptyDraft("education-1", next);
  school.plan.introduction.paraphrase = "What school is for";
  const rows = myEssays([crime, school], [], [
    { questionId: "crime-1", topic: "Crime", prompt: "A question." },
    { questionId: "education-1", topic: "Education", prompt: "Another question." },
  ]);
  expect(rows.map(({ href, words, status }) => ({ href, words, status }))).toEqual([
    { href: "/practice/education-1/plan", words: 0, status: null },
    { href: "/practice/crime-1/write", words: 3, status: null },
  ]);
});

it("retains all submissions for a removed question and reports the latest review without a step link", () => {
  const work = snapshot("removed", { id: "recent", reviewedAt: now.toISOString() });
  const older = snapshot("removed", { id: "older", submittedAt: "2026-12-26T15:00:00Z", question: "First prompt?" });
  const [row] = myEssays([], [older, work], []);
  expect(row).toMatchObject({ questionId: "removed", href: undefined, status: "Reviewed", submissions: [work, older] });
});
