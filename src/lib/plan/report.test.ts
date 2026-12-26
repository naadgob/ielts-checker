import { expect, test } from "vitest";
import { getIdeaPrompts, getStructures } from "@/lib/content";
import { emptyDraft } from "@/lib/storage";
import type { SentenceStructure } from "@/types/essay";
import { buildReport } from "./report";

const options = { topicName: "Crime", question: "What affects crime?", type: "problem-solution" as const, promptGroups: getIdeaPrompts() };

test("the report includes the student's work and preserves the essay exactly", () => {
  const draft = emptyDraft("crime-1", new Date());
  draft.analysis = { subject: "Crime", keyIssue: "Prevention", position: "Prevention matters." };
  draft.ideaNotes = { idea: "Crime prevention", "why-want": "Safer streets", "benefit-me": " " };
  draft.plan.body[0].role = "causes";
  draft.plan.body[0].topicSentence = "Poverty matters.";
  draft.essay = "First paragraph. \r\n\r\n Second paragraph.\n";
  const report = buildReport({ ...options, draft });
  expect(report).toContain("MY ANALYSIS\nGeneral topic: Crime\nKey issue: Prevention\nPosition: Prevention matters.");
  expect(report).toContain("MY IDEAS\nThe idea in this question: Crime prevention\nWhy would I, or anyone else, want this? Safer streets");
  expect(report).not.toContain("How does it benefit me?");
  expect(report).toContain("MY PLAN\nBody 1: This paragraph is only about the causes.\nBody 2: -\n\nPoverty matters.");
  expect(report.endsWith("MY ESSAY (4 words)\n" + draft.essay)).toBe(true);
});

test("missing work uses a dash", () => {
  const draft = emptyDraft("crime-1", new Date());
  expect(buildReport({ ...options, draft })).toBe(
    "Crime\nQuestion: What affects crime?\n\nMY ANALYSIS\nGeneral topic: -\nKey issue: -\nPosition: -\n\nMY IDEAS\n-\n\nMY PLAN\nBody 1: -\nBody 2: -\n\n-\n\nMY ESSAY (0 words)\n-",
  );
});

test("teacher content provides all six structure IDs exactly once", () => {
  const ids: SentenceStructure[] = ["simple", "compound", "complex", "relative", "passive", "inversion"];
  expect(getStructures().map(structure => structure.id)).toEqual(ids);
});

test("a Task 1 report has the labels and the order of Task 1", () => {
  const draft = emptyDraft("task1-museums", new Date());
  draft.analysis = { subject: "Visitors", keyIssue: "Thousands", position: "All rose" };
  draft.ideaNotes = { "t1-highest": "Art, 90" };
  draft.plan.conclusion.summary = "Overall, one.";
  draft.plan.body[0] = { ...draft.plan.body[0], about: "rises", topicSentence: "Point." };
  const report = buildReport({ topicName: "Museums", question: "Q", draft,
    promptGroups: [{ id: "personal", title: "t", intro: "i", prompts: [{ id: "t1-highest", label: "Highest?", example: "e" }] }] });
  expect(report).toContain("Task 1: Museums\nTask: Q");
  expect(report).toContain("What it shows: Visitors\nUnits and time: Thousands\nMain features: All rose");
  expect(report).toContain("MY NOTES\nHighest? Art, 90");
  expect(report).toContain("Details 1: rises\nDetails 2: -\n\nOverall, one.\nPoint.");
});
