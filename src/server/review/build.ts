import { getParagraphs } from "@/lib/essay/outline";
import { countWords } from "@/lib/essay/words";
import type { TextRange } from "@/types/essay";
import {
  analysisSchema, criterionIds, rawAnalysisSchema, rawBandsSchema, reviewSchema,
  type Analysis, type Bands, type CriterionId, type Quote, type RawAnalysis,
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

/** The review as the first request gives it: bands, no analysis yet. */
export function buildReview({ answer, ...input }: Pick<Review, "questionId" | "question" | "essay" | "source" | "createdAt" | "checkId"> & {
  answer: unknown;
}): ReviewResult {
  const parsed = rawBandsSchema.safeParse(answer);
  const badAnswer = { ok: false, reason: "bad-answer" } as const;
  if (!parsed.success) return badAnswer;

  const { criteria } = parsed.data;
  const review = reviewSchema.safeParse({
    ...input,
    format: 2,
    band: overallBand(criteria),
    bands: Object.fromEntries(criterionIds.map(id => [id, criteria[id].band])) as Bands,
    analysis: null,
  });
  return review.success ? { ok: true, review: review.data } : badAnswer;
}

/** Quotes become places in the essay. Null is a bad answer. */
export function buildAnalysis(essay: string, answer: unknown): Analysis | null {
  const parsed = rawAnalysisSchema.safeParse(answer);
  if (!parsed.success) return null;
  const raw = parsed.data;
  const outline = getParagraphs(essay);
  // An empty quote has no place, and findQuote would not come to an end with it.
  const places = (quote: Quote) => quote.text ? findQuote(essay, outline, quote) : [];
  const first = (quote: Quote | null): TextRange | null => quote && ([...places(quote)][0] ?? null);
  const criterion = ({ why, strengths, weaknesses, next }: RawAnalysis["criteria"][CriterionId]) => ({
    why, next,
    strengths: strengths.map(({ text, quote }) => ({ text, at: first(quote) })),
    weaknesses: weaknesses.map(({ text, fix, quote }) => ({ text, fix, at: first(quote) })),
  });

  const corrections: Analysis["corrections"] = [];
  let found = false;
  for (const { quote, ...item } of raw.corrections) {
    const ranges = [...places(quote)];
    found ||= ranges.length > 0;
    const { corrected, why } = item;
    if (!corrected.trim() || !why.trim() || quote.text === corrected || countWords(quote.text) > 12 || countWords(corrected) > 12) continue;
    const range = ranges.find(range => !corrections.some(other => range.start < other.end && other.start < range.end));
    if (range) corrections.push({ ...range, ...item });
  }
  if (raw.corrections.length && !found) return null;

  const patterns = raw.patterns.flatMap(({ quotes, ...pattern }) => {
    const taken: TextRange[] = [];
    for (const quote of quotes) {
      // The same quote twice means two places.
      const range = [...places(quote)].find(range => !taken.some(other => other.start === range.start && other.end === range.end));
      if (range) taken.push(range);
    }
    return taken.length ? { ...pattern, places: taken } : [];
  });
  const words = raw.vocabulary.flatMap(({ quote, better, why }) => {
    const at = first(quote);
    return at ? { at, better, why } : [];
  });
  const numbers = new Set<number>();

  return analysisSchema.safeParse({
    summary: raw.summary,
    priorities: raw.priorities.slice(0, 3),
    question: raw.question,
    criteria: {
      task: criterion(raw.criteria.task),
      coherence: criterion(raw.criteria.coherence),
      vocabulary: criterion(raw.criteria.vocabulary),
      grammar: criterion(raw.criteria.grammar),
    },
    paragraphs: raw.paragraphs.filter(({ number }) => {
      if (number < 1 || number > outline.length || numbers.has(number)) return false;
      numbers.add(number);
      return true;
    }),
    corrections: corrections.sort((a, b) => a.start - b.start),
    patterns: patterns.slice(0, 3),
    words: words.slice(0, 5),
    practice: raw.practice,
  }).data ?? null;
}
