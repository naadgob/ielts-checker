import { z } from "zod";
import { paragraphRoles, type BodyParagraphPlan, type Draft } from "@/types/draft";
import { reviewSchema, type Review } from "@/types/review";
import { resetTimer } from "./timer";

export { startTimer, pauseTimer, remainingMs, formatLeft, resetTimer } from "./timer";

export type SaveResult = {ok: true} | {ok: false; reason: "quota" | "unavailable"};
export interface DraftStore {
  get(questionId: string): Draft | null;
  save(draft: Draft): SaveResult;
  list(): Draft[];
  remove(questionId: string): void;
  getSavedPhrases(topicId: string): string[];
  toggleSavedPhrase(topicId: string, phrase: string): SaveResult;
}

const draftPrefix = "ielts:v1:draft:";
const reviewPrefix = "ielts:v1:review:";
const phrasePrefix = "ielts:v1:phrases:";
const unavailable = {ok: false, reason: "unavailable"} as const;
const string = z.string();
const paragraph = z.strictObject({
  about: string,
  role: z.enum(Object.values(paragraphRoles).flat()).nullable(),
  ideas: string, topicSentence: string, explanation: string, example: string, link: string,
});
const schema: z.ZodType<Draft> = z.strictObject({
  questionId: string.min(1),
  analysis: z.strictObject({subject: string, keyIssue: string, position: string}),
  ideaNotes: z.record(string, string),
  plan: z.strictObject({
    introduction: z.strictObject({paraphrase: string, position: string}),
    body: z.tuple([paragraph, paragraph]),
    conclusion: z.strictObject({summary: string, answer: string}),
  }),
  essay: string,
  timer: z.strictObject({remainingMs: z.number().nonnegative(), startedAt: z.number().nonnegative().nullable()}),
  updatedAt: z.iso.datetime({offset:true}),
});
const phrases = z.array(string);

export function emptyDraft(questionId: string, now: Date): Draft {
  const body = (): BodyParagraphPlan => ({
    about: "", role: null, ideas: "", topicSentence: "", explanation: "", example: "", link: "",
  });
  return {
    questionId,
    analysis: {subject:"", keyIssue:"", position:""},
    ideaNotes: {},
    plan: {
      introduction: {paraphrase:"", position:""},
      body: [body(),body()],
      conclusion: {summary:"", answer:""},
    },
    essay: "",
    timer: resetTimer(),
    updatedAt: now.toISOString(),
  };
}

function parse<T>(raw: string, validator: z.ZodType<T>): T | undefined {
  try {
    return validator.safeParse(JSON.parse(raw)).data;
  } catch {
    return undefined;
  }
}

// Keep the latest damaged value at the documented key without losing earlier backups.
function backup(storage: Storage, key: string, raw: string) {
  const name = "ielts:v1:broken:" + key;
  const previous = storage.getItem(name);
  if (previous === raw) return;
  if (previous !== null) {
    let index = 1;
    while (storage.getItem(name + ":" + index) !== null) index++;
    storage.setItem(name + ":" + index, previous);
  }
  storage.setItem(name, raw);
}

function update<T>(storage: Storage, key: string, validator: z.ZodType<T>, next: (old: T | null) => T): SaveResult {
  try {
    const raw = storage?.getItem(key) ?? null;
    const old = raw === null ? null : parse(raw, validator);
    if (raw !== null && old === undefined) backup(storage, key, raw);
    // Replace only after backup succeeds. A failed setItem leaves the original intact.
    storage.setItem(key, JSON.stringify(next(old ?? null)));
    return {ok:true};
  } catch (error) {
    if (error instanceof Error && ["QuotaExceededError","NS_ERROR_DOM_QUOTA_REACHED"].includes(error.name)) {
      return {ok:false, reason:"quota"};
    }
    return unavailable;
  }
}

interface ReviewStore {
  getReview(questionId: string): Review | null;
  saveReview(review: Review): SaveResult;
}

export function createLocalDraftStore(storage: Storage | null): DraftStore & ReviewStore {
  function read<T>(key: string, validator: z.ZodType<T>): T | null {
    try {
      const raw = storage?.getItem(key) ?? null;
      return raw === null ? null : parse(raw, validator) ?? null;
    } catch {
      return null;
    }
  }

  function get(id: string) {
    const draft = read(draftPrefix + id, schema);
    return draft?.questionId === id ? draft : null;
  }

  return {
    get,
    save(draft) {
      if (!storage || !schema.safeParse(draft).success) return unavailable;
      const key = draftPrefix + draft.questionId;
      const forQuestion = schema.refine(old => old.questionId === draft.questionId);
      return update(storage, key, forQuestion, () => draft);
    },
    list() {
      const drafts: Draft[] = [];
      try {
        for (let i = 0; storage && i < storage.length; i++) {
          const key = storage.key(i);
          if (!key?.startsWith(draftPrefix)) continue;
          const draft = get(key.slice(draftPrefix.length));
          if (draft) drafts.push(draft);
        }
      } catch {
        // Storage access may be revoked while enumerating.
      }
      return drafts.sort((a,b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
    },
    remove(id) {
      try {
        storage?.removeItem(draftPrefix + id);
      } catch {
        // The contract has no error channel for removal.
      }
    },
    getReview(id) {
      const review = read(reviewPrefix + id, reviewSchema);
      return review?.questionId === id ? review : null;
    },
    saveReview(review) {
      if (!storage || !reviewSchema.safeParse(review).success) return unavailable;
      const forQuestion = reviewSchema.refine(old => old.questionId === review.questionId);
      return update(storage, reviewPrefix + review.questionId, forQuestion, () => review);
    },
    getSavedPhrases(id) {
      return read(phrasePrefix + id, phrases) ?? [];
    },
    toggleSavedPhrase(id, phrase) {
      const key = phrasePrefix + id;
      if (!storage) return unavailable;
      return update(storage, key, phrases, old => {
        const saved = new Set(old);
        if (!saved.delete(phrase)) saved.add(phrase);
        return [...saved];
      });
    },
  };
}

export function createBrowserDraftStore() {
  try {
    return createLocalDraftStore(window.localStorage);
  } catch {
    return createLocalDraftStore(null);
  }
}

export function getReview(questionId: string): Review | null {
  return createBrowserDraftStore().getReview(questionId);
}

export function saveReview(review: Review): SaveResult {
  return createBrowserDraftStore().saveReview(review);
}
