export interface Submission {
  id: string;
  questionId: string;
  topic: string;
  question: string;
  essay: string;
  submittedAt: string;
  reviewedAt: string | null;
}

export type SubmitResult =
  | { ok: true; submission: Submission }
  | { ok: false; reason: "too-short" | "too-long" | "limit" | "unavailable" };
