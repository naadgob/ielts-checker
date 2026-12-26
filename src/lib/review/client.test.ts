import { afterEach, expect, it, vi } from "vitest";
import { requestReview } from "./client";

const input = { questionId: "crime-2", essay: "my essay" };
const unavailable = { ok: false, reason: "unavailable" };

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("maps network, HTTP and JSON failures to unavailable", async () => {
  vi.stubGlobal("fetch", vi.fn()
    .mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValueOnce(new Response(null, { status: 500 }))
    .mockResolvedValueOnce(Response.json({ unrelated: true }))
    .mockResolvedValueOnce(new Response("invalid")));
  for (let i = 0; i < 4; i++) expect(await requestReview(input)).toEqual(unavailable);
});

it("aborts after the server has given up, even if the request never settles", async () => {
  vi.useFakeTimers();
  const fetch = vi.fn(() => new Promise(() => {}));
  vi.stubGlobal("fetch", fetch);
  const result = requestReview(input);
  await vi.advanceTimersByTimeAsync(230_000);
  expect(fetch).toHaveBeenCalledWith("/api/review", expect.objectContaining({ signal: expect.any(AbortSignal) }));
  expect(await result).toEqual(unavailable);
});

it("returns when the caller aborts", async () => {
  vi.stubGlobal("fetch", vi.fn(() => new Promise(() => {})));
  const controller = new AbortController();
  const result = requestReview(input, controller.signal);
  controller.abort();
  expect(await result).toEqual(unavailable);
});
