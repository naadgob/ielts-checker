import { describe, expect, it, vi } from "vitest";
import sample from "../../../content/task2/sample-review.json";
import { POST } from "@/app/api/review/route";
import { buildReview, overallBand } from "./build";
import { reviewEssay, type ReviewSource } from "./index";
import { sampleSource } from "./sample";

// Access to the route is tested in src/app/access.test.ts.
vi.mock("@/server/auth/request", () => ({ getStudent: async () => ({ id: "student" }) }));
// The route reads the questions with the teacher's edits.
process.env.DATABASE_URL = "pglite:memory";

const now = new Date("2026-12-26T12:00:00Z");
const at = { questionId: "crime-2", question: "Student question", source: "ai", createdAt: now.toISOString() } as const;
const correction = (text: string, paragraph = 1, corrected = "fixed") =>
  ({ quote: { paragraph, text }, corrected, why: "Explanation.", criterion: "grammar" });
const answer = (essay: string, corrections: ReturnType<typeof correction>[]) =>
  buildReview({ ...at, essay, answer: { ...sample.answer, corrections } });
const bad = { ok: false, reason: "bad-answer" };

describe("review assembly", () => {
  it.each([[6,6,7,6,6.5], [6,7,7,7,7], [6,6,6,6,6], [6,6,7,7,6.5], [9,9,9,9,9]])(
    "rounds %i, %i, %i, %i to %s", (task, coherence, vocabulary, grammar, expected) => {
      expect(overallBand({ task: { band: task }, coherence: { band: coherence },
        vocabulary: { band: vocabulary }, grammar: { band: grammar } })).toBe(expected);
    },
  );

  it("finds the five sample corrections and criterion locations", async () => {
    const result = await reviewEssay({ ...at, essay: "word ".repeat(25) }, sampleSource, now);
    if (!result.ok) throw new Error(result.reason);
    const { review } = result;
    expect(review).toMatchObject({ questionId: at.questionId, source: "sample", band: 6.5, essay: sample.essay });
    expect(review.question).not.toBe(at.question);
    expect(review.corrections.map(({ start, end }) => review.essay.slice(start, end))).toEqual([
      "nobody want", "In the other hand", "learn a job", "many informations", "should to spend",
    ]);
    const range = review.criteria.task.improve?.at;
    expect(range && review.essay.slice(range.start, range.end)).toBe("This essay will discuss both views.");
    expect(review.criteria.coherence.good?.at).toBeNull();
  });

  it("uses whole words and the next unoccupied place for repeated quotes", () => {
    const essay = "He wanted what they want. They want.";
    const result = answer(essay, [correction("want"), correction("want"), correction("want")]);
    if (!result.ok) throw new Error(result.reason);
    expect(result.review.corrections.map(item => item.start)).toEqual([essay.indexOf("want."), essay.lastIndexOf("want.")]);
  });

  it("skips missing quotes, missing paragraphs, unchanged phrases and long replacements", () => {
    const long = "one two three four five six seven eight nine ten eleven twelve thirteen";
    const result = answer("Some words here. " + long, [
      correction("absent"), correction("Some", 9), correction(long),
      correction("Some", 1, long), correction("Some", 1, "Some"), correction("words"),
    ]);
    if (!result.ok) throw new Error(result.reason);
    expect(result.review.corrections).toMatchObject([{ start: 5, end: 10 }]);
    expect(result.review.corrections).toHaveLength(1);
    expect(result.review.criteria.task.improve?.at).toBeNull();
  });

  it("distinguishes an empty list from unusable corrections", () => {
    expect(answer("some text", [])).toMatchObject({ ok: true, review: { corrections: [] } });
    expect(answer("some text", [correction("missing")])).toEqual(bad);
    for (const unusable of [correction("some", 1, "some"), correction("some", 1, " ")]) {
      expect(answer("some text", [unusable])).toMatchObject({ ok: true, review: { corrections: [] } });
    }
  });

  it("keeps the first ten accepted corrections then sorts them by position", () => {
    const words = Array.from({ length: 12 }, (_, i) => "word" + i);
    const result = answer(words.join(" "), [...words].reverse().map(word => correction(word)));
    if (!result.ok) throw new Error(result.reason);
    expect(result.review.corrections.map(({ start, end }) => result.review.essay.slice(start, end))).toEqual(words.slice(2));
  });

  it("rejects fractional or out-of-range criteria, extra fields and missing criteria", () => {
    const { task, ...rest } = sample.answer.criteria;
    for (const invalid of [
      { ...sample.answer, criteria: { ...rest, task: { ...task, band: 6.5 } } },
      { ...sample.answer, criteria: { ...rest, task: { ...task, band: 10 } } },
      { ...sample.answer, extra: true },
      { ...sample.answer, next: " " },
      { ...sample.answer, criteria: rest },
    ]) {
      expect(buildReview({ ...at, essay: sample.essay, answer: invalid })).toEqual(bad);
    }
  });
});

it("enforces the student input limits before running the source and maps source failure", async () => {
  const run = vi.fn().mockRejectedValue(new Error("source failed"));
  const source: ReviewSource = { id: "ai", run };
  const exact = "word ".repeat(19) + "w".repeat(7905);
  const submit = (essay: string) => reviewEssay({ ...at, essay }, source, now);
  expect(await submit("word ".repeat(19))).toEqual({ ok: false, reason: "too-short" });
  expect(await submit(exact + "w")).toEqual({ ok: false, reason: "too-long" });
  expect(run).not.toHaveBeenCalled();
  expect(await submit(exact)).toEqual({ ok: false, reason: "unavailable" });
  expect(run).toHaveBeenCalledOnce();
});

it("returns 400 for invalid request bodies, 404 for an unknown question and 200 for review results", async () => {
  const post = (body: string) => POST(new Request("http://localhost/api/review", {
    method: "POST", body, headers: { host: "localhost", origin: "http://localhost" },
  }));
  expect((await post("invalid")).status).toBe(400);
  expect((await post(JSON.stringify({ questionId: "crime-2", essay: "", extra: true }))).status).toBe(400);
  expect((await post(JSON.stringify({ questionId: "missing", essay: "" }))).status).toBe(404);
  const rejected = await post(JSON.stringify({ questionId: "crime-2", essay: "" }));
  expect(rejected.status).toBe(200);
  expect(await rejected.json()).toEqual({ ok: false, reason: "too-short" });
  const sample = await post(JSON.stringify({ questionId: "crime-2", essay: "word ".repeat(25) }));
  expect(sample.status).toBe(200);
  expect(await sample.json()).toMatchObject({ ok: true, review: { source: "sample", band: 6.5 } });
});
