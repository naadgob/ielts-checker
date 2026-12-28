import { afterEach, describe, expect, it, vi } from "vitest";
import type { AnalysisResult } from "@/types/review";
import { feedbackState, freshest, joinWait, needsAnalysis, runningDelay, waitForAnalysis } from "./analysis-wait";
import { testAnalysis, testReview } from "./test-review";

const checkId = "11111111-1111-4111-8111-111111111111";
const waiting = testReview({ source: "ai", checkId });
const ready = testReview({ source: "ai", checkId, analysis: testAnalysis() });
const fail = (reason: "running" | "unavailable" | "limit"): AnalysisResult => ({ ok: false, reason });
const signal = () => new AbortController().signal;

afterEach(() => vi.useRealTimers());

describe("what to show", () => {
  it("asks only for a real check without its analysis", () => {
    expect(needsAnalysis(waiting)).toBe(checkId);
    expect(needsAnalysis(ready)).toBeNull();
    expect(needsAnalysis(testReview())).toBeNull();
    expect(needsAnalysis(null)).toBeNull();
  });

  it("names the state", () => {
    expect(feedbackState(ready, null)).toBe("ready");
    expect(feedbackState(waiting, null)).toBe("waiting");
    expect(feedbackState(waiting, { checkId, reason: "unavailable" })).toBe("failed");
    expect(feedbackState(waiting, { checkId, reason: "bad-answer" })).toBe("failed");
    expect(feedbackState(waiting, { checkId, reason: "limit" })).toBe("none");
    expect(feedbackState(waiting, { checkId, reason: "not-found" })).toBe("none");
    // The failure of an earlier check says nothing about this one.
    expect(feedbackState(waiting, { checkId: "another", reason: "limit" })).toBe("waiting");
  });

  it("keeps a shown analysis of the same check only", () => {
    expect(freshest(ready, waiting)).toBe(ready);
    const other = testReview({ source: "ai", checkId: "22222222-2222-4222-8222-222222222222" });
    expect(freshest(ready, other)).toBe(other);
    expect(freshest(waiting, ready)).toBe(ready);
    expect(freshest(ready, null)).toBeNull();
  });
});

describe("when to ask again", () => {
  it("asks again after 10 seconds while the analysis is being written", async () => {
    vi.useFakeTimers();
    const request = vi.fn().mockResolvedValueOnce(fail("running")).mockResolvedValue(fail("limit"));
    const result = waitForAnalysis(checkId, signal(), request);
    await vi.advanceTimersByTimeAsync(runningDelay - 1);
    expect(request).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(await result).toEqual(fail("limit"));
    expect(request).toHaveBeenCalledTimes(2);
  });

  it("does not repeat a failure by itself", async () => {
    const request = vi.fn().mockResolvedValue(fail("unavailable"));
    expect(await waitForAnalysis(checkId, signal(), request)).toEqual(fail("unavailable"));
    expect(request).toHaveBeenCalledTimes(1);
  });

  it("stops waiting when aborted during the pause", async () => {
    vi.useFakeTimers();
    const controller = new AbortController();
    const request = vi.fn().mockResolvedValue(fail("running"));
    const result = waitForAnalysis(checkId, controller.signal, request);
    await vi.advanceTimersByTimeAsync(1);
    controller.abort();
    expect(await result).toBeNull();
    expect(request).toHaveBeenCalledTimes(1);
  });
});

describe("one wait for one check", () => {
  const never = () => {
    const wait = vi.fn((_: string, signal: AbortSignal) => new Promise<null>(resolve =>
      signal.addEventListener("abort", () => resolve(null))));
    return wait;
  };

  it("does not ask twice when an effect leaves and joins again at once", async () => {
    const wait = never();
    const first = joinWait("strict", wait);
    first.leave();
    const second = joinWait("strict", wait);
    await Promise.resolve();
    expect(wait).toHaveBeenCalledTimes(1);
    expect(wait.mock.calls[0]![1].aborted).toBe(false);
    second.leave();
    await second.result;
    expect(wait.mock.calls[0]![1].aborted).toBe(true);
  });

  it("starts anew after everyone has left", async () => {
    const wait = never();
    const first = joinWait("again", wait);
    first.leave();
    await first.result;
    joinWait("again", wait).leave();
    expect(wait).toHaveBeenCalledTimes(2);
  });

  it("starts anew after an answer, for the retry button", async () => {
    const wait = vi.fn().mockResolvedValue(fail("unavailable"));
    await joinWait("retry", wait).result;
    await joinWait("retry", wait).result;
    expect(wait).toHaveBeenCalledTimes(2);
  });
});
