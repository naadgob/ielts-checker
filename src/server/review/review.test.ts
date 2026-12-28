import { describe, expect, it, vi } from "vitest";
import sample1 from "../../../content/task1/sample-review.json";
import sample from "../../../content/task2/sample-review.json";
import { POST } from "@/app/api/review/route";
import { buildAnalysis, buildReview, overallBand } from "./build";
import { reviewEssay, type ReviewSource } from "./index";
import { sampleSource } from "./sample";
import { rawAnalysis, rawBands } from "./test-answers";

// Access to the route is tested in src/app/access.test.ts.
vi.mock("@/server/auth/request", () => ({ getStudent: async () => ({ id: "student" }) }));
// The route reads the questions with the teacher's edits.
process.env.DATABASE_URL = "pglite:memory";

const now = new Date("2026-12-26T12:00:00Z");
const at = { questionId: "crime-2", question: "Student question", source: "ai", createdAt: now.toISOString() } as const;
const quote = (text: string, paragraph = 1) => ({ paragraph, text });
const correction = (text: string, paragraph = 1, corrected = "fixed") =>
  ({ quote: quote(text, paragraph), corrected, why: "Explanation.", type: "word", criterion: "grammar", serious: false });
const analysis = (essay: string, parts: object) => buildAnalysis(essay, { ...rawAnalysis(), ...parts });
const corrected = (essay: string, corrections: ReturnType<typeof correction>[]) => analysis(essay, { corrections });
const marked = (essay: string, items: { start: number; end: number }[]) => items.map(({ start, end }) => essay.slice(start, end));
const point = (text: string) => ({ text: "Point.", quote: quote(text) });

describe("bands", () => {
  it.each([[6,6,7,6,6.5], [6,7,7,7,7], [6,6,6,6,6], [6,6,7,7,6.5], [9,9,9,9,9]])(
    "rounds %i, %i, %i, %i to %s", (task, coherence, vocabulary, grammar, expected) => {
      expect(overallBand({ task: { band: task }, coherence: { band: coherence },
        vocabulary: { band: vocabulary }, grammar: { band: grammar } })).toBe(expected);
    },
  );

  it("gives the bands without an analysis, with the overall band counted here", () => {
    expect(buildReview({ ...at, checkId: crypto.randomUUID(), essay: "Text.", answer: rawBands() }))
      .toMatchObject({ ok: true, review: { format: 2, band: 6.5, analysis: null,
        bands: { task: 6, coherence: 6, vocabulary: 7, grammar: 6 } } });
  });

  it("rejects fractional or out-of-range bands, extra fields and missing criteria", () => {
    const { criteria } = rawBands();
    const { task, ...rest } = criteria;
    for (const invalid of [
      { criteria: { ...rest, task: { ...task, band: 6.5 } } },
      { criteria: { ...rest, task: { ...task, band: 10 } } },
      { criteria, extra: true },
      { criteria: { ...rest, task: { ...task, extra: 1 } } },
      { criteria: rest },
      null,
    ]) {
      expect(buildReview({ ...at, checkId: crypto.randomUUID(), essay: "Text.", answer: invalid }))
        .toEqual({ ok: false, reason: "bad-answer" });
    }
  });
});

describe("analysis assembly", () => {
  it.each([["crime-1", sample], ["task1-getting-to-work", sample1]] as const)(
    "shows the example %s whole: every quote of it is found", async (_, file) => {
      const data = file === sample1 ? "data" : undefined;
      const result = await reviewEssay({ ...at, essay: "word ".repeat(25), data }, sampleSource, now);
      if (!result.ok) throw new Error(result.reason);
      const { review } = result;
      expect(review).toMatchObject({ checkId: null, source: "sample", essay: file.essay, bands: file.bands });
      expect(review.question).not.toBe(at.question);
      const { analysis } = file;
      const shown = review.analysis!;
      expect(marked(review.essay, shown.corrections)).toEqual(analysis.corrections.map(item => item.quote.text));
      expect(shown.patterns.map(({ places }) => marked(review.essay, places)))
        .toEqual(analysis.patterns.map(({ quotes }) => quotes.map(item => item.text)));
      expect(marked(review.essay, shown.words.map(word => word.at))).toEqual(analysis.vocabulary.map(item => item.quote.text));
      for (const id of ["task", "coherence", "vocabulary", "grammar"] as const) for (const list of ["strengths", "weaknesses"] as const) {
        expect(shown.criteria[id][list].map(({ at }) => at && review.essay.slice(at.start, at.end)))
          .toEqual(analysis.criteria[id][list].map(item => item.quote?.text ?? null));
      }
      expect(shown.paragraphs).toEqual(analysis.paragraphs);
      expect(shown.priorities).toEqual(analysis.priorities);
    });

  it("treats a quote that is not found by what it is for", () => {
    const criterion = { why: "Why.", next: "Next.",
      strengths: [point("absent")], weaknesses: [{ ...point("absent"), fix: "Fix." }] };
    const pattern = (...texts: string[]) => ({ name: texts[0]!, rule: "Rule.", quotes: texts.map(text => quote(text)), check: "Check." });
    const word = (text: string) => ({ quote: quote(text), better: ["x"], why: "Why." });
    const result = analysis("Some words here.", {
      criteria: { ...rawAnalysis().criteria, task: criterion },
      corrections: [correction("absent"), correction("Some", 9), correction(""), correction("words")],
      patterns: [pattern("absent", "here"), pattern("absent", ""), pattern("Some")],
      vocabulary: [word("absent"), word(""), word("here")],
    })!;
    expect(result.criteria.task.strengths).toEqual([{ text: "Point.", at: null }]);
    expect(result.criteria.task.weaknesses).toEqual([{ text: "Point.", fix: "Fix.", at: null }]);
    expect(result.corrections).toMatchObject([{ start: 5, end: 10 }]);
    expect(result.patterns.map(item => item.places)).toEqual([[{ start: 11, end: 15 }], [{ start: 0, end: 4 }]]);
    expect(result.words).toEqual([{ at: { start: 11, end: 15 }, better: ["x"], why: "Why." }]);
  });

  it("uses whole words and the next unoccupied place for repeated quotes", () => {
    const essay = "He wanted what they want. They want.";
    const result = corrected(essay, [correction("want"), correction("want"), correction("want")])!;
    expect(result.corrections.map(item => item.start)).toEqual([essay.indexOf("want."), essay.lastIndexOf("want.")]);
    const word = { quote: quote("want"), better: ["wish"], why: "Why." };
    const pattern = { name: "N", rule: "R", check: "C", quotes: [quote("want"), quote("want"), quote("want")] };
    const other = analysis(essay, { vocabulary: [word], patterns: [pattern] })!;
    expect(other.words[0]!.at.start).toBe(essay.indexOf("want."));
    expect(other.patterns[0]!.places.map(place => place.start)).toEqual([essay.indexOf("want."), essay.lastIndexOf("want.")]);
  });

  it("drops overlapping, unchanged, empty and long corrections", () => {
    const long = "one two three four five six seven eight nine ten eleven twelve thirteen";
    const result = corrected("Some words here. " + long, [
      correction("words here"), correction("words"), correction(long),
      correction("Some", 1, long), correction("Some", 1, "Some"), correction("Some", 1, " "),
    ])!;
    expect(result.corrections).toMatchObject([{ start: 5, end: 15 }]);
    expect(result.corrections).toHaveLength(1);
  });

  it("keeps all corrections, more than ten too, in the order of the text", () => {
    const words = Array.from({ length: 14 }, (_, i) => "word" + i);
    const essay = words.join(" ");
    expect(marked(essay, corrected(essay, [...words].reverse().map(word => correction(word)))!.corrections)).toEqual(words);
  });

  it("keeps the first three priorities and patterns and the first five words", () => {
    const words = Array.from({ length: 7 }, (_, i) => "word" + i);
    const result = analysis(words.join(" "), {
      priorities: words.map(title => ({ title, what: "W", how: "H", criterion: "task" })),
      patterns: words.map(name => ({ name, rule: "R", check: "C", quotes: [quote(name)] })),
      vocabulary: words.map(text => ({ quote: quote(text), better: [], why: text })),
    })!;
    expect(result.priorities.map(item => item.title)).toEqual(words.slice(0, 3));
    expect(result.patterns.map(item => item.name)).toEqual(words.slice(0, 3));
    expect(result.words.map(item => item.why)).toEqual(words.slice(0, 5));
  });

  it("drops notes on paragraphs the essay does not have and repeated numbers", () => {
    const note = (number: number, comment: string) => ({ number, comment, todo: null });
    expect(analysis("One.\n\nTwo.", { paragraphs: [note(0, "a"), note(2, "b"), note(2, "c"), note(3, "d"), note(1, "e")] })!
      .paragraphs.map(item => item.comment)).toEqual(["b", "e"]);
  });

  it("takes empty lists, but not an empty summary or advice, nor corrections of which none is found", () => {
    expect(analysis("some text", {})).toMatchObject({ question: [], corrections: [], patterns: [], words: [], practice: [], paragraphs: [] });
    expect(analysis("some text", { summary: " " })).toBeNull();
    expect(analysis("some text", { priorities: [] })).toBeNull();
    expect(analysis("some text", { extra: 1 })).toBeNull();
    expect(corrected("some text", [correction("missing")])).toBeNull();
    for (const unusable of [correction("some", 1, "some"), correction("some", 1, " ")]) {
      expect(corrected("some text", [unusable])).toMatchObject({ corrections: [] });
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
