// The second request, seen from the browser: what to show and when to ask again.
import type { AnalysisError, AnalysisResult, Review } from "@/types/review";
import { requestAnalysis } from "./client";

export const runningDelay = 10_000;

export type AnalysisFailure = Exclude<AnalysisError, "running">;
export type Failed = { checkId: string; reason: AnalysisFailure };
/** "failed" has a button to try again, "none" has not: there is no feedback to come. */
export type FeedbackState = "ready" | "waiting" | "failed" | "none";

/** The check whose analysis we still have to ask for. */
export function needsAnalysis(review: Review | null | undefined): string | null {
  return review?.source === "ai" && !review.analysis ? review.checkId : null;
}

export function feedbackState(review: Review, failed: Failed | null): FeedbackState {
  if (review.analysis) return "ready";
  if (failed?.checkId !== review.checkId) return "waiting";
  return failed!.reason === "limit" || failed!.reason === "not-found" ? "none" : "failed";
}

/** A stored record must not take away the analysis of the same check which is on the screen. */
export function freshest(shown: Review | null | undefined, stored: Review | null): Review | null {
  const keep = shown?.analysis && stored && !stored.analysis && shown.checkId === stored.checkId;
  return keep ? shown : stored;
}

function pause(time: number, signal: AbortSignal) {
  return new Promise<void>(resolve => {
    const done = () => {
      clearTimeout(timer);
      signal.removeEventListener("abort", done);
      resolve();
    };
    const timer = setTimeout(done, time);
    signal.addEventListener("abort", done);
  });
}

export type Outcome =
  Extract<AnalysisResult, { ok: true }> | { ok: false; reason: AnalysisFailure } | null;

/** Asks until there is an answer. Null when we stopped waiting. */
export async function waitForAnalysis(checkId: string, signal: AbortSignal, request = requestAnalysis): Promise<Outcome> {
  while (!signal.aborted) {
    const result = await request(checkId, signal);
    if (signal.aborted) break;
    if (result.ok || result.reason !== "running") return result as Outcome;
    await pause(runningDelay, signal);
  }
  return null;
}

const waits = new Map<string, { controller: AbortController; result: Promise<Outcome>; users: number }>();

/** One wait for one check, however many ask. It stops when the last one has left. */
export function joinWait(checkId: string, wait = waitForAnalysis) {
  let entry = waits.get(checkId);
  if (!entry) {
    const controller = new AbortController();
    const created = { controller, users: 0, result: wait(checkId, controller.signal) };
    const forget = () => {
      if (waits.get(checkId) === created) waits.delete(checkId);
    };
    void created.result.then(forget, forget);
    waits.set(checkId, entry = created);
  }
  const joined = entry;
  joined.users++;
  return {
    result: joined.result,
    leave() {
      joined.users--;
      // Not at once: React strict mode leaves and joins again in the same tick.
      queueMicrotask(() => {
        if (joined.users > 0) return;
        joined.controller.abort();
        if (waits.get(checkId) === joined) waits.delete(checkId);
      });
    },
  };
}
