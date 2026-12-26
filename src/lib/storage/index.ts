import { z } from "zod";
import { paragraphRoles, type BodyParagraphPlan, type Draft } from "@/types/draft";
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

function write(storage: Storage, key: string, data: Draft | string[]): SaveResult {
  try {
    storage.setItem(key, JSON.stringify(data));
    return {ok:true};
  } catch (error) {
    if (error instanceof Error && ["QuotaExceededError","NS_ERROR_DOM_QUOTA_REACHED"].includes(error.name)) {
      return {ok:false, reason:"quota"};
    }
    return unavailable;
  }
}

export function createLocalDraftStore(storage: Storage): DraftStore {
  // null = empty slot, undefined = unreadable. Never replace unreadable data on autosave.
  function read<T>(key: string, validator: z.ZodType<T>): T | null | undefined {
    try {
      const raw = storage.getItem(key);
      if (raw === null) return null;
      return validator.safeParse(JSON.parse(raw)).data;
    } catch {
      return undefined;
    }
  }

  function get(id: string) {
    const draft = read(draftPrefix + id, schema);
    return draft?.questionId === id ? draft : null;
  }

  return {
    get,
    save(draft) {
      if (!schema.safeParse(draft).success) return unavailable;
      const key = draftPrefix + draft.questionId;
      const old = read(key, schema);
      if (old !== null && old?.questionId !== draft.questionId) return unavailable;
      return write(storage, key, draft);
    },
    list() {
      const drafts: Draft[] = [];
      try {
        for (let i = 0; i < storage.length; i++) {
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
        storage.removeItem(draftPrefix + id);
      } catch {
        // The contract has no error channel for removal.
      }
    },
    getSavedPhrases(id) {
      return read(phrasePrefix + id, phrases) ?? [];
    },
    toggleSavedPhrase(id, phrase) {
      const key = phrasePrefix + id;
      const old = read(key, phrases);
      if (old === undefined) return unavailable;
      const saved = new Set(old);
      if (!saved.delete(phrase)) saved.add(phrase);
      return write(storage, key, [...saved]);
    },
  };
}
