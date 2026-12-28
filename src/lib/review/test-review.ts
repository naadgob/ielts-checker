import { buildAnalysis } from "@/server/review/build";
import { rawAnalysis } from "@/server/review/test-answers";
import type { Review } from "@/types/review";

/** A stored review, for tests only. */
export function testReview(values: Partial<Review> = {}): Review {
  return {
    format: 2, checkId: null, questionId: "crime-1", question: "Test", essay: "Test essay", source: "sample",
    createdAt: new Date(1000).toISOString(), band: 6, bands: { task: 6, coherence: 6, vocabulary: 6, grammar: 6 },
    analysis: null, ...values,
  };
}

export const testAnalysis = (summary = "Summary.") => buildAnalysis("Test essay", { ...rawAnalysis(), summary })!;

export const oldReview = (questionId = "crime-1") => {
  const criterion = { band: 6, good: null, improve: null };
  return {
    questionId, question: "Test", essay: "Test essay", source: "sample" as const, createdAt: new Date(1000).toISOString(),
    band: 6, next: "Old advice", corrections: [],
    criteria: { task: criterion, coherence: criterion, vocabulary: criterion, grammar: criterion },
  };
};
