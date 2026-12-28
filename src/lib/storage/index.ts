import { z } from "zod";
import type { BodyParagraphPlan, Draft } from "@/types/draft";
import { oldReviewSchema, reviewSchema, type Analysis, type Review } from "@/types/review";
import { draftSchema } from "./schema";
import { studentPrefix } from "../sync/store";
import { resetTimer } from "./timer";
import { taskOf } from "../tasks";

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

export { draftSchema } from "./schema";
const unavailable = {ok: false, reason: "unavailable"} as const;
const phrases = z.array(z.string());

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
    timer: resetTimer(taskOf(questionId)),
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
  const name = key.startsWith("ielts:v1:") ? "ielts:v1:broken:" + key :
    key.slice(0, key.indexOf(":", "ielts:v2:".length) + 1) + "broken:" + key;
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
    if (key.startsWith("ielts:v2:") && typeof window !== "undefined") window.dispatchEvent(new CustomEvent("ielts:local-save", { detail: key }));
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
  /** Null when the stored review is not of this check: nothing is saved. */
  saveAnalysis(questionId: string, checkId: string, analysis: Analysis): SaveResult | null;
}

export function createLocalDraftStore(storage: Storage | null, student?: string): DraftStore & ReviewStore {
  const prefix = student ? studentPrefix(student) : "ielts:v1:";
  const draftPrefix = prefix + "draft:", reviewPrefix = prefix + "review:", phrasePrefix = prefix + "phrases:";
  function read<T>(key: string, validator: z.ZodType<T>): T | null {
    try {
      const raw = storage?.getItem(key) ?? null;
      return raw === null ? null : parse(raw, validator) ?? null;
    } catch {
      return null;
    }
  }

  function get(id: string) {
    const draft = read(draftPrefix + id, draftSchema);
    return draft?.questionId === id ? draft : null;
  }

  function getReview(id: string) {
    const review = read(reviewPrefix + id, reviewSchema);
    return review?.questionId === id ? review : null;
  }

  function saveReview(review: Review): SaveResult {
    if (!storage || !reviewSchema.safeParse(review).success) return unavailable;
    // A record of the old form is replaced, not backed up as damaged.
    const forQuestion = z.union([reviewSchema, oldReviewSchema]).refine(old => old.questionId === review.questionId);
    return update(storage, reviewPrefix + review.questionId, forQuestion, () => review);
  }

  return {
    get,
    save(draft) {
      if (!storage || !draftSchema.safeParse(draft).success) return unavailable;
      const key = draftPrefix + draft.questionId;
      const forQuestion = draftSchema.refine(old => old.questionId === draft.questionId);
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
    getReview,
    saveReview,
    saveAnalysis(questionId, checkId, analysis) {
      const review = getReview(questionId);
      return review?.checkId === checkId ? saveReview({ ...review, analysis }) : null;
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
    return createLocalDraftStore(window.localStorage, document.documentElement.dataset.student);
  } catch {
    return createLocalDraftStore(null);
  }
}

export { clearStudent } from "../sync/store";

export function getReview(questionId: string): Review | null {
  return createBrowserDraftStore().getReview(questionId);
}

export function saveReview(review: Review): SaveResult {
  return createBrowserDraftStore().saveReview(review);
}

export function saveAnalysis(questionId: string, checkId: string, analysis: Analysis): SaveResult | null {
  return createBrowserDraftStore().saveAnalysis(questionId, checkId, analysis);
}
