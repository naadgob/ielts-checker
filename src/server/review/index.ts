import { countWords } from "@/lib/essay/words";
import type { ReviewResult } from "@/types/review";
import type { PictureType } from "../pictures";
import { buildReview } from "./build";

/** "data" is the Task 1 drawing in words, "pictures" the teacher's own ones in base64. */
export type ReviewInput = { question: string; essay: string; data?: string; pictures?: { type: PictureType; data: string }[] };

export interface ReviewSource {
  id: "sample" | "ai";
  /** Without "data" the essay is Task 2. */
  run(input: ReviewInput): Promise<{ question: string; essay: string; answer: unknown }>;
}

/** Thrown by a source when no check is left. */
export class LimitReached extends Error {}

export async function reviewEssay(
  { questionId, ...input }: ReviewInput & { questionId: string },
  source: ReviewSource,
  now: Date,
): Promise<ReviewResult> {
  const { essay } = input;
  if (countWords(essay) < 20) return { ok: false, reason: "too-short" };
  if (essay.length > 8000) return { ok: false, reason: "too-long" };

  let response;
  try {
    response = await source.run(input);
  } catch (error) {
    return { ok: false, reason: error instanceof LimitReached ? "limit" : "unavailable" };
  }
  return buildReview({ ...response, questionId, source: source.id, createdAt: now.toISOString() });
}
