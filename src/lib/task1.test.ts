import { describe, expect, it } from "vitest";
import sample from "../../content/task1/sample-review.json";
import { detailPromptsSchema, task1Kinds } from "@/types/content";
import { getDetailPrompts, getTaskPhrases, getTasks, getTopics } from "./content";
import { segments } from "@/components/EssayLine/EssayLine";
import { activeSlot, getOutline } from "./essay/outline";
import { splitEssay } from "./essay/pieces";
import { shapes } from "./plan/shape";
import { planProgress, planText } from "./plan/text";
import { stepHref, stepsOf } from "./steps";
import { emptyDraft, resetTimer } from "./storage";
import { getResume, getResumeHref } from "./storage/resume";
import { taskOf } from "./tasks";
import { taskPrompt } from "./taskText";

const tasks = getTasks();

it("tells the task by the id", () => {
  expect(taskOf("task1-museums")).toBe(1);
  expect(["crime-1", "task-1", "my-task1-x"].map(taskOf)).toEqual([2, 2, 2]);
  expect(getTopics().flatMap(topic => topic.questions).filter(({ id }) => taskOf(id) === 1)).toEqual([]);
});

it("starts a Task 1 work with 20 minutes", () => {
  expect(emptyDraft("task1-museums", new Date()).timer).toEqual({ remainingMs: 20 * 60 * 1000, startedAt: null });
  expect(emptyDraft("crime-1", new Date()).timer).toEqual(resetTimer(2));
});

it("names two steps in its own way and opens its own first step", () => {
  expect(stepsOf(1).map(([, label]) => label)).toEqual(["Phrases", "Question", "Details", "Plan", "Write", "Check"]);
  expect(stepHref("read", { topicId: "task1-museums", questionId: "task1-museums" })).toBe("/practice/task1-museums/read");
});

it("puts the overview second", () => {
  const slots = (count: number) => getOutline(Array(count).fill("One").join("\n"), 1).map(part => part.slot);
  expect(slots(3)).toEqual(["intro", "conclusion", "body-1"]);
  expect(slots(5)).toEqual(["intro", "conclusion", "body-1", "body-2", "extra"]);
});

it("counts and writes the plan in the order of Task 1", () => {
  const { plan } = emptyDraft("task1-museums", new Date());
  expect(planText(plan, 1).missing).toEqual(["intro", "conclusion", "body-1", "body-2"]);
  plan.introduction = { paraphrase: "Intro.", position: "Not used." };
  plan.conclusion = { summary: "Overall, one.", answer: "" };
  plan.body[0] = { ...plan.body[0], topicSentence: "Point.", explanation: "Numbers.", example: "Compare.", link: "Not used." };
  plan.body[1].topicSentence = "Other.";
  expect(planText(plan, 1).text).toBe("Intro.\nOverall, one.\nPoint. Numbers. Compare.\nOther.");
  expect(planProgress(plan, 1)).toEqual([1, 0.5, 1, 1 / 3]);
});

it("resumes the newest work of the two tasks", () => {
  const list = [{ name: "Crime", questions: [{ id: "crime-1" }] }, { name: "Task 1: Museums", questions: [{ id: "task1-museums" }] }];
  const draft = (id: string, day: number) => ({ ...emptyDraft(id, new Date(Date.UTC(2026, 11, day))), ideaNotes: { note: "x" } });
  const resume = getResume([draft("crime-1", 1), draft("task1-museums", 2)], list)!;
  expect(resume).toMatchObject({ topicName: "Task 1: Museums", step: "ideas" });
  expect(getResumeHref(resume)).toBe("/practice/task1-museums/ideas");
  expect(getResume([draft("crime-1", 3), draft("task1-museums", 2)], list)?.topicName).toBe("Crime");
});

describe("Task 1 materials", () => {
  it("has ten tasks with their own ids", () => {
    expect(tasks).toHaveLength(10);
    expect(new Set(tasks.map(task => task.id)).size).toBe(10);
    expect(tasks.every(task => taskOf(task.id) === 1)).toBe(true);
    expect(taskPrompt(tasks[0]!)).toMatch(/make comparisons where relevant\. Write at least 150 words\.$/);
  });

  it("has numbers that fit", () => {
    for (const task of tasks) for (const visual of task.visuals) {
      if (visual.type === "line" || visual.type === "bar")
        for (const series of visual.series) expect(series.values, task.id).toHaveLength(visual.x.length);
      if (visual.type === "table")
        for (const row of visual.rows) expect(row.values, task.id).toHaveLength(visual.columns.length);
      if (visual.type === "pies")
        for (const chart of visual.charts) expect(chart.parts.reduce((sum, part) => sum + part.value, 0), task.id).toBe(100);
      if (visual.type === "maps") for (const item of visual.maps.flatMap(map => map.items)) {
        expect(item.x + item.w, item.label).toBeLessThanOrEqual(visual.width);
        expect(item.y + item.h, item.label).toBeLessThanOrEqual(visual.height);
      }
    }
  });

  it("has phrases and detail questions for every kind", () => {
    for (const kind of task1Kinds) {
      expect(getTaskPhrases(kind).length, kind).toBeGreaterThan(1);
      const prompts = detailPromptsSchema.shape.prompts.parse(getDetailPrompts(kind));
      expect(new Set(prompts.map(prompt => prompt.id)).size).toBe(prompts.length);
    }
  });

  it("quotes the sample essay as it is written", () => {
    expect(tasks.map(task => task.id)).toContain(sample.questionId);
    const paragraphs = sample.essay.split("\n");
    const quotes: { paragraph: number; text: string }[] = [];
    JSON.stringify(sample.analysis, (key, value) => {
      if (key === "quote" && value) quotes.push(value);
      return value;
    });
    expect(quotes.length).toBeGreaterThan(3);
    for (const { paragraph, text } of quotes) expect(paragraphs[paragraph - 1]).toContain(text);
  });
});

it("counts words to 150 and splits the essay in the order of Task 1", () => {
  expect([shapes[1].words, shapes[2].words]).toEqual([150, 250]);
  const essay = "Intro.\nOverall.\nDetails.\nMore.";
  expect(splitEssay(essay, [], [], 1).map(part => part.label)).toEqual(["Intro", "Overview", "Details 1", "Details 2"]);
  expect(segments(getOutline(essay, 1), 1).map(part => part.slot)).toEqual(["intro", "conclusion", "body-1", "body-2"]);
  expect(activeSlot("Intro.\n", 7, 1)).toBe("conclusion");
  expect(resetTimer(1).remainingMs).toBe(20 * 60 * 1000);
});
