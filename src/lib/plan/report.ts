import { countWords } from "@/lib/essay/words";
import { taskOf } from "@/lib/tasks";
import { analysisNames } from "@/lib/taskText";
import type { IdeaPromptGroup, QuestionType } from "@/types/content";
import type { Draft } from "@/types/draft";
import { focusSentence, knownRole } from "./roles";
import { shapes } from "./shape";
import { planText } from "./text";

export function buildReport({ topicName, question, type, draft, promptGroups }: {
  topicName: string; question: string; type?: QuestionType; draft: Draft; promptGroups: readonly IdeaPromptGroup[];
}) {
  const blank = (text: string) => text.trim() || "-";
  const { analysis, ideaNotes, plan, essay } = draft;
  const task = taskOf(draft.questionId);
  const { labels } = shapes[task];
  const names = analysisNames[task];
  const prompts = [{ id: "idea", label: "The idea in this question:" }, ...promptGroups.flatMap(group => group.prompts)];
  const ideas = prompts.filter(({ id }) => ideaNotes[id]?.trim()).map(({ id, label }) => label + " " + ideaNotes[id]);
  const body = plan.body.map((paragraph, index) => {
    const label = labels[index ? "body-2" : "body-1"] + ": ";
    if (!type) return label + blank(paragraph.about);
    const role = knownRole(paragraph.role, type);
    return label + (role || paragraph.about.trim() ? focusSentence(role, paragraph.about) : "-");
  });
  return [
    task === 1 ? "Task 1: " + topicName : topicName,
    (task === 1 ? "Task: " : "Question: ") + question,
    "",
    "MY ANALYSIS",
    names.subject + ": " + blank(analysis.subject),
    names.keyIssue + ": " + blank(analysis.keyIssue),
    names.position + ": " + blank(analysis.position),
    "",
    task === 1 ? "MY NOTES" : "MY IDEAS",
    ...(ideas.length ? ideas : ["-"]),
    "",
    "MY PLAN",
    ...body,
    "",
    blank(planText(plan, task).text),
    "",
    "MY ESSAY (" + countWords(essay) + " words)",
    essay || "-",
  ].join("\n");
}
