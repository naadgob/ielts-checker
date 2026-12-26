import { countWords } from "@/lib/essay/words";
import type { IdeaPromptGroup } from "@/types/content";
import type { Draft } from "@/types/draft";
import { focusSentence } from "./roles";
import { planText } from "./text";

export function buildReport({ topicName, question, draft, promptGroups }: {
  topicName: string; question: string; draft: Draft; promptGroups: readonly IdeaPromptGroup[];
}) {
  const blank = (text: string) => text.trim() || "-";
  const { analysis, ideaNotes, plan, essay } = draft;
  const prompts = [{ id: "idea", label: "The idea in this question:" }, ...promptGroups.flatMap(group => group.prompts)];
  const ideas = prompts.filter(({ id }) => ideaNotes[id]?.trim()).map(({ id, label }) => label + " " + ideaNotes[id]);
  const body = plan.body.map(({ role, about }, index) =>
    "Body " + (index + 1) + ": " + (role || about.trim() ? focusSentence(role, about) : "-"));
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
