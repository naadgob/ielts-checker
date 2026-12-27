import { countWords } from "@/lib/essay/words";
import type { Draft } from "@/types/draft";
import type { Submission } from "@/types/submission";
import { getDraftResume, getResumeHref } from "./resume";

export type EssayQuestion = { questionId: string; topic: string; prompt: string };

export function myEssays(drafts: readonly Draft[], submissions: readonly Submission[], questions: readonly EssayQuestion[]) {
  const current = new Map(questions.map(question => [question.questionId, question]));
  const local = new Map(drafts.map(draft => [draft.questionId, draft]));
  const history = new Map<string, Submission[]>();
  for (const item of submissions) {
    const items = history.get(item.questionId);
    if (items) items.push(item);
    else history.set(item.questionId, [item]);
  }

  return [...new Set([...local.keys(), ...history.keys()])].flatMap(questionId => {
    const question = current.get(questionId);
    const items = history.get(questionId) ?? [];
    items.sort((a, b) => Date.parse(b.submittedAt) - Date.parse(a.submittedAt));
    const latest = items[0];
    const draft = question ? local.get(questionId) : undefined;
    if (!latest && !draft) return [];
    const resume = draft ? getDraftResume(draft) : { words: countWords(latest!.essay), step: "write" as const };
    return [{
      questionId,
      topic: question?.topic ?? latest!.topic,
      prompt: question?.prompt ?? latest!.question,
      words: resume.words,
      step: resume.step,
      href: question ? getResumeHref({ questionId, step: resume.step }) : undefined,
      updatedAt: Math.max(Date.parse(draft?.updatedAt ?? "") || 0, Date.parse(latest?.submittedAt ?? "") || 0),
      status: latest ? latest.reviewedAt ? "Reviewed" : "Submitted" : null,
      submissions: items,
    }];
  }).sort((a, b) => b.updatedAt - a.updatedAt);
}
