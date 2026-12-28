import type { z } from "zod";
import {
  analysisResultSchema, reviewResultSchema, type AnalysisResult, type ReviewError, type ReviewResult,
} from "@/types/review";

const unavailable = { ok: false, reason: "unavailable" } as const;

export const reviewErrorMessages: Record<ReviewError, string> = {
  "too-short": "Write at least 20 words first.",
  "too-long": "Your essay is too long to check. Make it shorter and try again.",
  limit: "You have used all your checks for now. Try again later.",
  unavailable: "We could not check your essay. Wait a moment and try again.",
  "bad-answer": "We could not check your essay. Wait a moment and try again.",
};

/** Never throws: whatever goes wrong is "unavailable". */
async function post<T>(url: string, input: object, schema: z.ZodType<T>, wait: number, signal?: AbortSignal) {
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (signal?.aborted) return unavailable;
  const interrupted = new Promise<typeof unavailable>(resolve => {
    controller.signal.addEventListener("abort", () => resolve(unavailable), { once: true });
  });
  signal?.addEventListener("abort", abort, { once: true });
  const timeout = setTimeout(abort, wait);
  const request = async () => {
    try {
      const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
        signal: controller.signal,
      });
      if (response.status !== 200) return unavailable;
      const result = schema.safeParse(await response.json());
      return result.success ? result.data : unavailable;
    } catch {
      return unavailable;
    }
  };
  try {
    return await Promise.race([request(), interrupted]);
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener("abort", abort);
  }
}

// Both waits are longer than the server waits for its AI.
export async function requestReview(input: { questionId: string; essay: string }, signal?: AbortSignal): Promise<ReviewResult> {
  const result = await post("/api/review", input, reviewResultSchema, 230_000, signal);
  return result.ok && result.review.questionId !== input.questionId ? unavailable : result;
}

export function requestAnalysis(checkId: string, signal?: AbortSignal): Promise<AnalysisResult> {
  return post("/api/review/analysis", { checkId }, analysisResultSchema, 310_000, signal);
}
