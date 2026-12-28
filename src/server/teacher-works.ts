import "server-only";
import { z } from "zod";
import { countWords } from "@/lib/essay/words";
import { hasPlan } from "@/lib/plan/text";
import { draftSchema } from "@/lib/storage/schema";
import type { Draft } from "@/types/draft";
import type { Review } from "@/types/review";
import { syncItemSchema } from "@/types/sync";
import type { Db } from "./db";
import { findStudent } from "./students";

// Everything here only reads. A broken record is skipped: it must not take the page down.

const workKey = /^[A-Za-z0-9_-]{1,80}$/;

export interface WorkSummary { essays: number; last: string | null }
export interface WorkRow { questionId: string; essay: boolean; /** Empty now, but an earlier version is kept. */ erased?: boolean; words: number; step: "Plan" | "Ideas" | "Question" | null; updatedAt: string }
export interface Version { essay: string; words: number; savedAt: string; otherDevice: boolean }

/** The time of a draft is its own one. If that is not a date, the time of the record stands in. */
function readDraft(key: string, value: unknown, recorded: Date): Draft | null {
  if (!value || typeof value !== "object") return null;
  const own = z.iso.datetime({ offset: true }).safeParse((value as { updatedAt?: unknown }).updatedAt);
  const draft = draftSchema.safeParse(own.success ? value : { ...value, updatedAt: recorded.toISOString() }).data;
  return draft?.questionId === key ? draft : null;
}

/** The furthest step with something written in it, null for an untouched draft. */
function startedStep({ plan, ideaNotes, analysis }: Draft): WorkRow["step"] {
  const written = (texts: string[]) => texts.some(text => text.trim());
  if (hasPlan(plan)) return "Plan";
  if (written(Object.values(ideaNotes))) return "Ideas";
  if (written(plan.body.map(body => body.ideas))) return "Plan";
  return written(Object.values(analysis)) ? "Question" : null;
}

function toRow(draft: Draft): WorkRow | null {
  const essay = !!draft.essay.trim();
  const step = startedStep(draft);
  if (!essay && !step) return null;
  return { questionId: draft.questionId, essay, words: countWords(draft.essay), step, updatedAt: draft.updatedAt };
}

const newer = (a: string, b: string) => Date.parse(b) - Date.parse(a);

export async function workSummaries(db: Db): Promise<Map<string, WorkSummary>> {
  const rows = await db.query<{ student_id: string; key: string; value: unknown; updated_at: Date }>(
    "select student_id, key, value, updated_at from works where kind = 'draft'");
  const summaries = new Map<string, WorkSummary>();
  for (const row of rows) {
    const draft = readDraft(row.key, row.value, row.updated_at);
    const work = draft && toRow(draft);
    if (!work) continue;
    const summary = summaries.get(row.student_id) ?? { essays: 0, last: null };
    if (work.essay) summary.essays++;
    if (!summary.last || newer(summary.last, work.updatedAt) > 0) summary.last = work.updatedAt;
    summaries.set(row.student_id, summary);
  }
  return summaries;
}

/** How many students have written something for each question. */
export async function questionUse(db: Db): Promise<Record<string, number>> {
  const [rows, submitted] = await Promise.all([
    db.query<{ student_id: string; key: string; value: unknown; updated_at: Date }>(
      "select student_id, key, value, updated_at from works where kind = 'draft'"),
    db.query<{ student_id: string; key: string }>("select distinct student_id, question_id as key from submissions"),
  ]);
  const work = new Map<string, Set<string>>();
  for (const row of [...submitted, ...rows.filter(row => {
    const draft = readDraft(row.key, row.value, row.updated_at);
    return draft && toRow(draft);
  })]) {
    const students = work.get(row.key) ?? new Set<string>();
    students.add(row.student_id);
    work.set(row.key, students);
  }
  return Object.fromEntries([...work].map(([key, students]) => [key, students.size]));
}

/** Null when there is no such student. The last work comes first. */
export async function studentWorks(db: Db, id: string) {
  const student = await findStudent(db, id);
  if (!student) return null;
  const rows = await db.query<{ key: string; value: unknown; updated_at: Date }>(
    "select key, value, updated_at from works where student_id = $1 and kind = 'draft'", [id]);
  const drafts = rows.flatMap(row => readDraft(row.key, row.value, row.updated_at) ?? []);
  const empty = drafts.filter(draft => !draft.essay.trim()).map(draft => draft.questionId);
  const copies = empty.length ? await db.query<{ key: string; value: unknown; saved_at: Date }>(
    `select key, value, saved_at from work_history where student_id = $1 and kind = 'draft'
     and key in (select json_array_elements_text($2::json))`, [id, JSON.stringify(empty)]) : [];
  const erased = new Set(copies.filter(copy => readDraft(copy.key, copy.value, copy.saved_at)?.essay.trim()).map(copy => copy.key));
  const works = drafts.flatMap((draft): WorkRow | [] => {
    const { questionId, updatedAt } = draft;
    if (erased.has(questionId)) return { questionId, essay: false, erased: true, words: 0, step: startedStep(draft), updatedAt };
    return toRow(draft) ?? [];
  }).sort((a, b) => newer(a.updatedAt, b.updatedAt));
  return { student, works };
}

export async function studentWork(db: Db, id: string, questionId: string, topicOf: (questionId: string) => string | undefined) {
  if (!workKey.test(questionId)) return null;
  const student = await findStudent(db, id);
  if (!student) return null;
  const topicId = topicOf(questionId) ?? null;
  const rows = await db.query<{ kind: string; key: string; version: number; value: unknown; updated_at: Date }>(
    `select kind, key, version, value, updated_at from works where student_id = $1
     and ((kind in ('draft', 'review') and key = $2) or (kind = 'phrases' and key = $3))`, [id, questionId, topicId]);
  const record = rows.find(row => row.kind === "draft");
  const draft = record && readDraft(record.key, record.value, record.updated_at);
  if (!draft) return null;

  let review: Review | null = null, phrases: string[] = [];
  for (const row of rows) {
    const item = syncItemSchema.safeParse({ kind: row.kind, key: row.key, version: row.version, value: row.value }).data;
    if (item?.kind === "review" && "format" in item.value) review = item.value;
    if (item?.kind === "phrases") phrases = item.value;
  }

  const copies = await db.query<{ value: unknown; conflict: boolean; saved_at: Date }>(
    "select value, conflict, saved_at from work_history where student_id = $1 and kind = 'draft' and key = $2 order by id desc",
    [id, questionId]);
  const versions: Version[] = [];
  const older = copies.flatMap(copy => {
    const old = readDraft(questionId, copy.value, copy.saved_at);
    return old?.essay.trim() ? { essay: old.essay, words: countWords(old.essay), savedAt: old.updatedAt, otherDevice: copy.conflict } : [];
  }).sort((a, b) => newer(a.savedAt, b.savedAt));
  for (const version of older) {
    const text = version.essay.trim();
    if (text !== draft.essay.trim() && text !== versions.at(-1)?.essay.trim()) versions.push(version);
  }
  return { student, draft, review, phrases, versions };
}

export type StudentWork = NonNullable<Awaited<ReturnType<typeof studentWork>>>;
