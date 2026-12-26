import "server-only";
import { createHash, createHmac, randomBytes } from "node:crypto";
import type { Db } from "../db";
import { toStudent, type Student, type StudentRow } from "../students";
import { normalizeCode } from "./codes";

export const studentDays = 365;
export const teacherDays = 30;

const day = 24 * 60 * 60 * 1000;
const createToken = () => randomBytes(32).toString("base64url");

export const studentHash = (token: string) => createHash("sha256").update(token).digest("hex");
/** Keyed by the password: a new password closes every teacher session. */
export const teacherHash = (token: string, password: string) => createHmac("sha256", password).update(token).digest("hex");

async function insert(db: Db, hash: string, studentId: string | null, days: number, now: Date) {
  await db.query("delete from sessions where expires_at <= $1", [now]);
  await db.query("insert into sessions (token_hash, student_id, created_at, expires_at) values ($1, $2, $3, $4)",
    [hash, studentId, now, new Date(now.getTime() + days * day)]);
}

export async function signInWithCode(db: Db, input: string, now = new Date()): Promise<{ token: string; student: Student } | null> {
  const code = normalizeCode(input);
  if (!code) return null;
  return db.transaction(async tx => {
    // The lock makes a new link or a removal wait, so that it also deletes this session.
    const [row] = await tx.query<StudentRow>("select * from students where code = $1 and removed_at is null for update", [code]);
    if (!row) return null;
    const token = createToken();
    await insert(tx, studentHash(token), row.id, studentDays, now);
    return { token, student: toStudent(row) };
  });
}

export async function findStudentByToken(db: Db, token: string, now = new Date()): Promise<Student | null> {
  const [row] = await db.query<StudentRow>(
    `select students.* from sessions join students on students.id = sessions.student_id
     where sessions.token_hash = $1 and sessions.expires_at > $2 and students.removed_at is null`,
    [studentHash(token), now]);
  return row ? toStudent(row) : null;
}

export async function createTeacherSession(db: Db, password: string, now = new Date()) {
  const token = createToken();
  await insert(db, teacherHash(token, password), null, teacherDays, now);
  return token;
}

export async function isTeacherToken(db: Db, token: string, password: string, now = new Date()) {
  const rows = await db.query("select 1 from sessions where token_hash = $1 and student_id is null and expires_at > $2",
    [teacherHash(token, password), now]);
  return rows.length > 0;
}

export async function deleteSession(db: Db, hash: string) {
  await db.query("delete from sessions where token_hash = $1", [hash]);
}
