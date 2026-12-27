import "server-only";

import { createHash } from "node:crypto";
import { countWords } from "@/lib/essay/words";
import { submissionMaxLength, submissionMinWords, submissionText } from "@/lib/submissions";
import { taskPrompt } from "@/lib/taskText";
import type { Submission, SubmitResult } from "@/types/submission";
import { getContent } from "./content";
import type { Db } from "./db";

type Question = Pick<Submission, "questionId" | "topic" | "question">;
type Row = {
  id: string; question_id: string; topic: string; question: string; essay: string;
  submitted_at: Date; reviewed_at: Date | null;
};
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const newest = "submitted_at desc, id desc";

function toSubmission(row: Row): Submission {
  return {
    id: row.id, questionId: row.question_id, topic: row.topic, question: row.question,
    essay: row.essay, submittedAt: row.submitted_at.toISOString(), reviewedAt: row.reviewed_at?.toISOString() ?? null,
  };
}

export async function submissionQuestion(db: Db, questionId: string, withHidden = false): Promise<Question | null> {
  const { tasks, topics } = await getContent(db, withHidden);
  const task = tasks.find(item => item.id === questionId);
  if (task) return { questionId, topic: task.name, question: taskPrompt(task) };
  for (const topic of topics) {
    const question = topic.questions.find(item => item.id === questionId);
    if (question) return { questionId, topic: topic.name, question: question.prompt };
  }
  return null;
}

/** A Check page that predates a teacher edit must not submit under the new prompt. */
export function submissionPromptVersion(prompt: string) {
  return '"' + createHash("sha256").update(prompt).digest("hex") + '"';
}

export async function submitEssay(db: Db, studentId: string, question: Question, input: string, now?: Date): Promise<SubmitResult> {
  if (!uuid.test(studentId)) return { ok: false, reason: "unavailable" };
  if (input.length > submissionMaxLength) return { ok: false, reason: "too-long" };
  const essay = submissionText(input);
  if (countWords(essay) < submissionMinWords) return { ok: false, reason: "too-short" };

  return db.transaction(async tx => {
    // One student at a time. A removal also takes this row lock.
    const [active] = await tx.query("select id from students where id = $1 and removed_at is null for update", [studentId]);
    if (!active) return { ok: false, reason: "unavailable" };
    const [latest] = await tx.query<Row>(
      `select * from submissions where student_id = $1 and question_id = $2 order by ${newest} limit 1`,
      [studentId, question.questionId]);
    if (latest?.essay === essay) return { ok: true, submission: toSubmission(latest) };

    const at = now ?? new Date();
    const day = new Date(at.getTime() - 24 * 60 * 60 * 1000);
    const [used] = await tx.query<{ count: number }>(
      "select count(*)::int as count from submissions where student_id = $1 and submitted_at > $2", [studentId, day]);
    if (used!.count >= 20) return { ok: false, reason: "limit" };
    // Keep the latest version unambiguous even when two writes land in the same millisecond.
    const [row] = await tx.query<Row>(
      `insert into submissions (student_id, question_id, topic, question, essay, submitted_at)
       values ($1, $2, $3, $4, $5, greatest($6::timestamptz,
         (select submitted_at + interval '1 microsecond' from submissions where id = $7))) returning *`,
      [studentId, question.questionId, question.topic, question.question, essay, at, latest?.id ?? null]);
    return { ok: true, submission: toSubmission(row!) };
  });
}

export async function questionSubmissions(db: Db, studentId: string, questionId: string): Promise<Submission[]> {
  if (!uuid.test(studentId)) return [];
  const rows = await db.query<Row>(
    `select * from submissions where student_id = $1 and question_id = $2 order by ${newest}`, [studentId, questionId]);
  return rows.map(toSubmission);
}

export async function latestSubmission(db: Db, studentId: string, questionId: string): Promise<Submission | null> {
  const [row] = await db.query<Row>(
    `select * from submissions where student_id = $1 and question_id = $2 order by ${newest} limit 1`, [studentId, questionId]);
  return row ? toSubmission(row) : null;
}

export async function studentSubmissions(db: Db, studentId: string): Promise<Submission[]> {
  const rows = await db.query<Row>(`select * from submissions where student_id = $1 order by ${newest}`, [studentId]);
  return rows.map(toSubmission);
}

export async function submittedQuestions(db: Db, studentId: string): Promise<string[]> {
  const rows = await db.query<{ question_id: string }>("select distinct question_id from submissions where student_id = $1", [studentId]);
  return rows.map(row => row.question_id);
}

export async function latestStudentSubmissions(db: Db, studentId: string): Promise<Submission[]> {
  const rows = await db.query<Row>(
    `select distinct on (question_id) * from submissions where student_id = $1 order by question_id, ${newest}`, [studentId]);
  return rows.map(toSubmission);
}

export async function findSubmission(db: Db, studentId: string, id: string): Promise<Submission | null> {
  if (!uuid.test(studentId) || !uuid.test(id)) return null;
  const [row] = await db.query<Row>("select * from submissions where student_id = $1 and id = $2", [studentId, id]);
  return row ? toSubmission(row) : null;
}

export async function setSubmissionReviewed(db: Db, studentId: string, id: string, reviewed: boolean): Promise<Submission | null> {
  if (!uuid.test(studentId) || !uuid.test(id)) return null;
  const [row] = await db.query<Row>(
    `update submissions set reviewed_at = case when $3 then coalesce(reviewed_at, now()) else null end
     where student_id = $1 and id = $2 returning *`, [studentId, id, reviewed]);
  return row ? toSubmission(row) : null;
}

export async function reviewQueue(db: Db) {
  const rows = await db.query<Row & { student_id: string; name: string }>(
    `select latest.*, students.name from (
       select distinct on (student_id, question_id) * from submissions order by student_id, question_id, ${newest}
     ) latest join students on students.id = latest.student_id
     where latest.reviewed_at is null and students.removed_at is null
     order by latest.submitted_at, latest.id`);
  return rows.map(row => ({
    id: row.id, studentId: row.student_id, name: row.name, questionId: row.question_id,
    topic: row.topic, words: countWords(row.essay), submittedAt: row.submitted_at.toISOString(),
  }));
}

export type QueueItem = Awaited<ReturnType<typeof reviewQueue>>[number];
