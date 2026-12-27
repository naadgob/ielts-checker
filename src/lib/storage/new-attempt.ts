import { submissionText } from "@/lib/submissions";
import { taskOf } from "@/lib/tasks";
import type { Draft } from "@/types/draft";
import type { Submission } from "@/types/submission";
import { resetTimer } from "./timer";

export function canStartAttempt(essay: string, submission: Submission | null) {
  return submission !== null && submissionText(essay) === submission.essay;
}

/** The saved submission owns the old text. Preserve all planning in the working draft. */
export function newAttempt(draft: Draft, submission: Submission): Draft {
  if (draft.questionId !== submission.questionId || !canStartAttempt(draft.essay, submission)) return draft;
  return { ...draft, essay: "", timer: resetTimer(taskOf(draft.questionId)) };
}
