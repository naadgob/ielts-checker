import { countWords } from "@/lib/essay/words";
import type { ReviewResult } from "@/types/review";
import { buildReview } from "./build";

export interface ReviewSource {
  id: "sample" | "ai";
  run(input: { question: string; essay: string }): Promise<{ question: string; essay: string; answer: unknown }>;
}

/** Thrown by a source when no check is left. */
export class LimitReached extends Error {}

export async function reviewEssay(
  { questionId, question, essay }: { questionId: string; question: string; essay: string },
  source: ReviewSource,
  now: Date,
): Promise<ReviewResult> {
  if (countWords(essay) < 20) return { ok: false, reason: "too-short" };
  if (essay.length > 8000) return { ok: false, reason: "too-long" };

  let response;
  try {
    response = await source.run({ question, essay });
  } catch (error) {
    return { ok: false, reason: error instanceof LimitReached ? "limit" : "unavailable" };
  }
  return buildReview({ ...response, questionId, source: source.id, createdAt: now.toISOString() });
}
