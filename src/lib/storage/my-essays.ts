import { countWords } from "@/lib/essay/words";
import { shapes } from "@/lib/plan/shape";
import { stepsOf } from "@/lib/steps";
import { taskOf } from "@/lib/tasks";
import type { Draft } from "@/types/draft";
import type { Submission } from "@/types/submission";
import { canStartAttempt } from "./new-attempt";
import { getDraftResume, getResumeHref } from "./resume";

export type EssayQuestion = { questionId: string; topic: string; prompt: string };
/** "removed": the teacher removed or hid the question, only the submitted essays are left. */
export type EssayKind = "empty" | "short" | "ready" | "changed" | "new-attempt" | "submitted" | "removed";

/** One row of "My work" for each question: the drafts of this browser and the submissions of the server. */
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

    const task = taskOf(questionId);
    const essay = draft ? draft.essay : latest!.essay;
    const words = countWords(essay);
    const kind: EssayKind = !question ? "removed"
      : !draft ? "submitted"
      : !latest ? !words ? "empty" : words < shapes[task].words ? "short" : "ready"
      : !essay.trim() ? "new-attempt"
      : canStartAttempt(essay, latest) ? "submitted" : "changed";
    const step = draft ? getDraftResume(draft).step : "write";
    return [{
      questionId,
      title: (task === 1 ? "Task 1: " : "") + (question?.topic ?? latest!.topic),
      prompt: question?.prompt ?? latest!.question,
      kind,
      group: kind === "submitted" || kind === "removed" ? "submitted" as const : "unfinished" as const,
      essay,
      words,
      target: shapes[task].words,
      stepName: stepsOf(task).find(([id]) => id === step)![1],
      resumeHref: getResumeHref({ questionId, step }),
      draft,
      latest,
      submissions: items,
      updatedAt: Math.max(Date.parse(draft?.updatedAt ?? "") || 0, Date.parse(latest?.submittedAt ?? "") || 0),
    }];
  }).sort((a, b) => b.updatedAt - a.updatedAt);
}

export type EssayEntry = ReturnType<typeof myEssays>[number];
