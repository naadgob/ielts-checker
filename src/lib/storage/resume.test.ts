import { expect, it } from "vitest";
import { emptyDraft } from "./index";
import { getOpenCategory, getResume, getResumeHref } from "./resume";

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

it("takes a new attempt of a submitted essay to Write", () => {
  const work = draft("crime-1", 1);
  work.plan.body[0].role = "agree";
  expect(getResume([work], topics, new Set(["crime-1"]))).toMatchObject({ words: 0, step: "write" });
  expect(getResume([work], topics, new Set(["crime-2"]))).toMatchObject({ step: "plan" });
});

it("finds the newest draft of one topic only", () => {
  const all = [...topics, { name: "Health", questions: [{ id: "health-1" }] }];
  const drafts = [draft("crime-1", 1, "one two"), draft("health-1", 3)];
  expect(getResume(drafts, [all[0]!])).toMatchObject({ questionId: "crime-1", words: 2, step: "write" });
  expect(getResume(drafts, [all[1]!])).toMatchObject({ questionId: "health-1", words: 0, step: "question" });
  expect(getResume([drafts[0]!], [all[1]!])).toBeNull();
});

it("opens the category of the essay to continue, else the first, and none before storage is read", () => {
  const all = [
    { name: "Crime", category: "Society", questions: [{ id: "crime-1" }] },
    { name: "Health", category: "Life", questions: [{ id: "health-1" }] },
  ];
  expect(getOpenCategory(null, all)).toBeNull();
  expect(getOpenCategory([], all)).toBe("Society");
  expect(getOpenCategory([draft("health-1", 2)], all)).toBe("Life");
});
