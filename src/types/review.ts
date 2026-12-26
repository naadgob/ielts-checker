import { z } from "zod";

export const criterionIds = ["task", "coherence", "vocabulary", "grammar"] as const;
const languageCriterion = z.enum(["coherence", "vocabulary", "grammar"]);
const criterionBand = z.int().min(1).max(9);
const rangeFields = { start: z.int().nonnegative(), end: z.int().positive() };
const range = z.strictObject(rangeFields);
const text = z.string().trim().min(1);
const quote = z.strictObject({ paragraph: z.int().positive(), text: z.string().min(1) });
const rawNote = z.strictObject({ text, quote: quote.nullable() });
const rawCriterion = z.strictObject({
  band: criterionBand, good: rawNote.nullable(), improve: rawNote.nullable(),
});
const correction = z.strictObject({
  ...rangeFields, corrected: z.string(), why: z.string(), criterion: languageCriterion,
});
const note = z.strictObject({ text: z.string(), at: range.nullable() });
const criterion = z.strictObject({
  band: criterionBand, good: note.nullable(), improve: note.nullable(),
});

export const rawReviewSchema = z.strictObject({
  next: text,
  criteria: z.strictObject({ task: rawCriterion, coherence: rawCriterion, vocabulary: rawCriterion, grammar: rawCriterion }),
  corrections: z.array(z.strictObject({
    quote, corrected: z.string(), why: z.string(), criterion: languageCriterion,
  })),
});

export const reviewSchema = z.strictObject({
  questionId: z.string().min(1),
  question: z.string(),
  essay: z.string(),
  createdAt: z.iso.datetime({ offset: true }),
  source: z.enum(["sample", "ai"]),
  band: z.number().min(1).max(9).multipleOf(0.5),
  next: z.string(),
  criteria: z.strictObject({ task: criterion, coherence: criterion, vocabulary: criterion, grammar: criterion }),
  corrections: z.array(correction).max(10),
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

export type CriterionId = (typeof criterionIds)[number];
export type LanguageCriterion = z.infer<typeof languageCriterion>;
export type Quote = z.infer<typeof quote>;
export type RawNote = z.infer<typeof rawNote>;
export type RawCriterion = z.infer<typeof rawCriterion>;
export type RawReview = z.infer<typeof rawReviewSchema>;
export type ReviewNote = z.infer<typeof note>;
export type CriterionReview = z.infer<typeof criterion>;
export type Correction = z.infer<typeof correction>;
export type Review = z.infer<typeof reviewSchema>;
export type ReviewError = z.infer<typeof reviewError>;
export type ReviewResult = z.infer<typeof reviewResultSchema>;
