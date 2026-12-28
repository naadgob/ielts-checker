import { z } from "zod";

export const criterionIds = ["task", "coherence", "vocabulary", "grammar"] as const;
const criterionId = z.enum(criterionIds);
const languageCriterion = z.enum(["coherence", "vocabulary", "grammar"]);
const criterionBand = z.int().min(1).max(9);
const rangeFields = { start: z.int().nonnegative(), end: z.int().positive() };
const range = z.strictObject(rangeFields);
const byCriterion = <T extends z.ZodType>(value: T) =>
  z.strictObject({ task: value, coherence: value, vocabulary: value, grammar: value });

// The answers of the models. No limits on texts here: the request schema of the analysis is made from these.
const rawBand = z.strictObject({ evidence: z.string(), limit: z.string(), band: criterionBand });
export const rawBandsSchema = z.strictObject({ criteria: byCriterion(rawBand) });

const rawQuote = z.strictObject({ paragraph: z.int(), text: z.string() });
const rawPoint = { text: z.string(), quote: z.union([rawQuote, z.null()]) };
const priority = z.strictObject({ title: z.string(), what: z.string(), how: z.string(), criterion: criterionId });
const part = z.strictObject({ part: z.string(), answered: z.enum(["fully", "partly", "no"]), comment: z.string() });
const paragraph = z.strictObject({ number: z.int(), comment: z.string(), todo: z.union([z.string(), z.null()]) });
const exercise = z.strictObject({ task: z.string(), goal: z.string() });

export const rawAnalysisSchema = z.strictObject({
  summary: z.string(),
  priorities: z.array(priority),
  question: z.array(part),
  criteria: byCriterion(z.strictObject({
    why: z.string(),
    strengths: z.array(z.strictObject(rawPoint)),
    weaknesses: z.array(z.strictObject({ ...rawPoint, fix: z.string() })),
    next: z.string(),
  })),
  paragraphs: z.array(paragraph),
  corrections: z.array(z.strictObject({
    quote: rawQuote, corrected: z.string(), why: z.string(), type: z.string(),
    criterion: languageCriterion, serious: z.boolean(),
  })),
  patterns: z.array(z.strictObject({ name: z.string(), rule: z.string(), quotes: z.array(rawQuote), check: z.string() })),
  vocabulary: z.array(z.strictObject({ quote: rawQuote, better: z.array(z.string()), why: z.string() })),
  practice: z.array(exercise),
});

// What we store and show: quotes have become places in the essay.
const at = z.union([range, z.null()]);
const filled = z.string().refine(value => value.trim() !== "");
export const analysisSchema = z.strictObject({
  summary: filled,
  priorities: z.array(priority).min(1).max(3),
  question: z.array(part),
  criteria: byCriterion(z.strictObject({
    why: z.string(),
    strengths: z.array(z.strictObject({ text: z.string(), at })),
    weaknesses: z.array(z.strictObject({ text: z.string(), fix: z.string(), at })),
    next: z.string(),
  })),
  paragraphs: z.array(paragraph),
  corrections: z.array(z.strictObject({
    ...rangeFields, corrected: z.string(), why: z.string(), type: z.string(),
    criterion: languageCriterion, serious: z.boolean(),
  })),
  patterns: z.array(z.strictObject({ name: z.string(), rule: z.string(), check: z.string(), places: z.array(range).min(1) })).max(3),
  words: z.array(z.strictObject({ at: range, better: z.array(z.string()), why: z.string() })).max(5),
  practice: z.array(exercise),
});

export const reviewSchema = z.strictObject({
  format: z.literal(2),
  checkId: z.uuid().nullable(),
  questionId: z.string().min(1),
  question: z.string(),
  essay: z.string(),
  createdAt: z.iso.datetime({ offset: true }),
  source: z.enum(["sample", "ai"]),
  band: z.number().min(1).max(9).multipleOf(0.5),
  bands: byCriterion(criterionBand),
  analysis: analysisSchema.nullable(),
}).refine(review => (review.checkId === null) === (review.source === "sample")).refine(({ essay, analysis }) => {
  if (!analysis) return true;
  const inEssay = ({ start, end }: z.infer<typeof range>) => start < end && end <= essay.length;
  const { criteria, corrections, patterns, words } = analysis;
  return corrections.every((item, i) => inEssay(item) && (corrections[i - 1]?.end ?? 0) <= item.start) &&
    Object.values(criteria).every(({ strengths, weaknesses }) =>
      [...strengths, ...weaknesses].every(item => !item.at || inEssay(item.at))) &&
    patterns.every(({ places }) => places.every(inEssay)) && words.every(word => inEssay(word.at));
});

// The first form, only for reading: the database and browsers may still hold such records.
const oldNote = z.strictObject({ text: z.string(), at: range.nullable() });
const oldCriterion = z.strictObject({ band: criterionBand, good: oldNote.nullable(), improve: oldNote.nullable() });
export const oldReviewSchema = z.strictObject({
  questionId: z.string().min(1),
  question: z.string(),
  essay: z.string(),
  createdAt: z.iso.datetime({ offset: true }),
  source: z.enum(["sample", "ai"]),
  band: z.number().min(1).max(9).multipleOf(0.5),
  next: z.string(),
  criteria: byCriterion(oldCriterion),
  corrections: z.array(z.strictObject({
    ...rangeFields, corrected: z.string(), why: z.string(), criterion: languageCriterion,
  })).max(10),
}).refine(review => {
  const inEssay = ({ start, end }: z.infer<typeof range>) => start < end && end <= review.essay.length;
  return review.corrections.every((item, i) => inEssay(item) &&
    ((review.corrections[i - 1]?.end ?? 0) <= item.start)) &&
    Object.values(review.criteria).every(({ good, improve }) =>
      [good, improve].every(item => !item?.at || inEssay(item.at)));
});

const reviewError = z.enum(["too-short", "too-long", "limit", "unavailable", "bad-answer"]);
export const reviewResultSchema = z.discriminatedUnion("ok", [
  z.strictObject({ ok: z.literal(true), review: reviewSchema }),
  z.strictObject({ ok: z.literal(false), reason: reviewError }),
]);

export const analysisRequestSchema = z.strictObject({ checkId: z.uuid() });
const analysisError = z.enum(["running", "unavailable", "bad-answer", "limit", "not-found"]);
export const analysisResultSchema = z.discriminatedUnion("ok", [
  z.strictObject({ ok: z.literal(true), analysis: analysisSchema }),
  z.strictObject({ ok: z.literal(false), reason: analysisError }),
]);

export type CriterionId = (typeof criterionIds)[number];
export type LanguageCriterion = z.infer<typeof languageCriterion>;
export type Bands = Record<CriterionId, number>;
export type RawBands = z.infer<typeof rawBandsSchema>;
export type Quote = z.infer<typeof rawQuote>;
export type RawAnalysis = z.infer<typeof rawAnalysisSchema>;
export type Analysis = z.infer<typeof analysisSchema>;
export type ReviewNote = Analysis["criteria"][CriterionId]["strengths"][number];
export type Correction = Analysis["corrections"][number];
export type Review = z.infer<typeof reviewSchema>;
export type OldReview = z.infer<typeof oldReviewSchema>;
export type ReviewError = z.infer<typeof reviewError>;
export type ReviewResult = z.infer<typeof reviewResultSchema>;
export type AnalysisError = z.infer<typeof analysisError>;
export type AnalysisResult = z.infer<typeof analysisResultSchema>;
