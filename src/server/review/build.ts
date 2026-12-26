import { getParagraphs } from "@/lib/essay/outline";
import { countWords } from "@/lib/essay/words";
import type { TextRange } from "@/types/essay";
import {
  criterionIds, rawReviewSchema, reviewSchema,
  type Correction, type CriterionId, type Quote, type RawCriterion, type RawNote,
  type Review, type ReviewResult,
} from "@/types/review";

export function overallBand(criteria: Record<CriterionId, { band: number }>): number {
  const mean = criterionIds.reduce((sum, id) => sum + criteria[id].band, 0) / criterionIds.length;
  return Math.round(mean * 2) / 2;
}

function* findQuote(essay: string, outline: ReturnType<typeof getParagraphs>, quote: Quote): Generator<TextRange, void> {
  const paragraph = outline[quote.paragraph - 1];
  if (!paragraph) return;
  const text = essay.slice(paragraph.start, paragraph.end);
  for (let start = text.indexOf(quote.text); start !== -1; start = text.indexOf(quote.text, start + 1)) {
    const end = start + quote.text.length;
    if (/^[\p{L}\p{N}]/u.test(quote.text) && /[\p{L}\p{N}]$/u.test(text.slice(0, start))) continue;
    if (/[\p{L}\p{N}]$/u.test(quote.text) && /^[\p{L}\p{N}]/u.test(text.slice(end))) continue;
    yield { start: paragraph.start + start, end: paragraph.start + end };
  }
}

export function buildReview({ answer, ...input }: Pick<Review, "questionId" | "question" | "essay" | "source" | "createdAt"> & {
  answer: unknown;
}): ReviewResult {
  const parsed = rawReviewSchema.safeParse(answer);
  const badAnswer = { ok: false, reason: "bad-answer" } as const;
  if (!parsed.success) return badAnswer;

  const { essay } = input;
  const raw = parsed.data;
  const outline = getParagraphs(essay);
  const note = (item: RawNote | null) => item && ({
    text: item.text, at: item.quote ? findQuote(essay, outline, item.quote).next().value ?? null : null,
  });
  const criterion = ({ band, good, improve }: RawCriterion) => ({ band, good: note(good), improve: note(improve) });
  const corrections: Correction[] = [];
  let found = false;
  for (const { quote, corrected, why, criterion: id } of raw.corrections) {
    found ||= !findQuote(essay, outline, quote).next().done;
    if (!corrected.trim() || !why.trim() || quote.text === corrected || countWords(quote.text) > 12 || countWords(corrected) > 12) continue;
    for (const range of findQuote(essay, outline, quote)) {
      if (corrections.some(item => range.start < item.end && item.start < range.end)) continue;
      corrections.push({ ...range, corrected, why, criterion: id });
      break;
    }
    if (corrections.length === 10) break;
  }
  if (raw.corrections.length && !found) return badAnswer;

  const review = reviewSchema.safeParse({
    ...input,
    band: overallBand(raw.criteria),
    next: raw.next,
    criteria: {
      task: criterion(raw.criteria.task),
      coherence: criterion(raw.criteria.coherence),
      vocabulary: criterion(raw.criteria.vocabulary),
      grammar: criterion(raw.criteria.grammar),
    },
    corrections: corrections.sort((a, b) => a.start - b.start),
  });
  return review.success ? { ok: true, review: review.data } : badAnswer;
}
