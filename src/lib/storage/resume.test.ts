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
  ], topics)).toEqual({ topicName: "Crime", questionId: "crime-2", words: 1 });
});

it("counts zero, one and 184 words", () => {
  for (const words of [0, 1, 184]) {
    expect(getResume([draft("crime-1", 1, "word ".repeat(words))], topics)?.words).toBe(words);
  }
});

it("resumes analysis until there are words in the essay", () => {
  expect(getResumeHref({ questionId: "crime-1", words: 0 })).toBe("/practice/crime-1/question");
  expect(getResumeHref({ questionId: "crime-1", words: 1 })).toBe("/practice/crime-1/write");
});
