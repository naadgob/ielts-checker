import { reviewResultSchema, type ReviewError, type ReviewResult } from "@/types/review";

const unavailable = { ok: false, reason: "unavailable" } as const;

export const reviewErrorMessages: Record<ReviewError, string> = {
  "too-short": "Write at least 20 words first.",
  "too-long": "Your essay is too long to check. Make it shorter and try again.",
  limit: "You have used all your checks for now. Try again later.",
  unavailable: "We could not check your essay. Wait a moment and try again.",
  "bad-answer": "We could not check your essay. Wait a moment and try again.",
};

export async function requestReview(input: { questionId: string; essay: string }, signal?: AbortSignal): Promise<ReviewResult> {
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (signal?.aborted) return unavailable;
  const interrupted = new Promise<ReviewResult>(resolve => {
    controller.signal.addEventListener("abort", () => resolve(unavailable), { once: true });
  });
  signal?.addEventListener("abort", abort, { once: true });
  // Longer than the server waits for the AI.
  const timeout = setTimeout(abort, 230_000);
  const request = async () => {
    try {
      const response = await fetch("/api/review", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
        signal: controller.signal,
      });
      if (response.status !== 200) return unavailable;
      const result = reviewResultSchema.safeParse(await response.json());
      if (!result.success || (result.data.ok && result.data.review.questionId !== input.questionId)) return unavailable;
      return result.data;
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
