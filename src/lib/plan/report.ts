import { countWords } from "@/lib/essay/words";
import type { IdeaPromptGroup, QuestionType } from "@/types/content";
import type { Draft } from "@/types/draft";
import { focusSentence, knownRole } from "./roles";
import { planText } from "./text";

export function buildReport({ topicName, question, type, draft, promptGroups }: {
  topicName: string; question: string; type: QuestionType; draft: Draft; promptGroups: readonly IdeaPromptGroup[];
}) {
  const blank = (text: string) => text.trim() || "-";
  const { analysis, ideaNotes, plan, essay } = draft;
  const prompts = [{ id: "idea", label: "The idea in this question:" }, ...promptGroups.flatMap(group => group.prompts)];
  const ideas = prompts.filter(({ id }) => ideaNotes[id]?.trim()).map(({ id, label }) => label + " " + ideaNotes[id]);
  const body = plan.body.map((paragraph, index) => {
    const role = knownRole(paragraph.role, type);
    return "Body " + (index + 1) + ": " + (role || paragraph.about.trim() ? focusSentence(role, paragraph.about) : "-");
  });
  return [
    topicName,
    "Question: " + question,
    "",
    "MY ANALYSIS",
    "General topic: " + blank(analysis.subject),
    "Key issue: " + blank(analysis.keyIssue),
    "Position: " + blank(analysis.position),
    "",
    "MY IDEAS",
    ...(ideas.length ? ideas : ["-"]),
    "",
    "MY PLAN",
    ...body,
    "",
    blank(planText(plan).text),
    "",
    "MY ESSAY (" + countWords(essay) + " words)",
    essay || "-",
  ].join("\n");
}
