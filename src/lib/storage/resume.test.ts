import { expect, it } from "vitest";
import { emptyDraft } from "./index";
import { getResume, getResumeHref } from "./resume";

const topics = [{ name: "Crime", questions: [{ id: "crime-1" }, { id: "crime-2" }] }];
const draft = (id: string, day: number, essay = "") => ({
  ...emptyDraft(id, new Date(Date.UTC(2026, 11, day))), essay,
});

it("finds the newest known draft even if the list is unsorted", () => {
  expect(getResume([], topics)).toBeNull();
  expect(getResume([draft("unknown", 3)], topics)).toBeNull();
  expect(getResume([
    draft("crime-2", 2, "one"),
    draft("unknown", 3),
    draft("crime-1", 1),
  ], topics)).toEqual({ topicName: "Crime", questionId: "crime-2", words: 1, step: "write" });
});

it("counts zero, one and 184 words", () => {
  for (const words of [0, 1, 184]) {
    expect(getResume([draft("crime-1", 1, "word ".repeat(words))], topics)?.words).toBe(words);
  }
});

it("resumes the furthest step with student work", () => {
  const empty = draft("crime-1", 1);
  const blank = { ...empty, ideaNotes: { note: "  " } };
  const withNote = { ...empty, ideaNotes: { note: "Cheap" } };
  withNote.plan.body[0].ideas = "Cheap";
  const withPlan = draft("crime-1", 1);
  withPlan.plan.body[0].role = "agree";
  for (const [work, step] of [[blank, "question"], [withNote, "ideas"], [withPlan, "plan"], [{ ...withNote, essay: "Hello" }, "write"]] as const) {
    const resume = getResume([work], topics)!;
    expect(resume.step).toBe(step);
    expect(getResumeHref(resume)).toBe("/practice/crime-1/" + step);
  }
});
