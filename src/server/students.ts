import "server-only";
import { createCode, normalizeCode } from "./auth/codes";
import type { Db } from "./db";

export interface Student { id: string; name: string; code: string; createdAt: string; removedAt: string | null }

export type StudentRow = { id: string; name: string; code: string; created_at: Date; removed_at: Date | null };

export function toStudent(row: StudentRow): Student {
  return {
    id: row.id, name: row.name, code: row.code,
    createdAt: row.created_at.toISOString(), removedAt: row.removed_at?.toISOString() ?? null,
  };
}

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** 1 to 60 characters without the outer spaces, or null. */
export function parseName(input: unknown) {
  if (typeof input !== "string") return null;
  const name = input.trim();
  const size = [...name].length;
  return size >= 1 && size <= 60 && !name.includes("\0") ? name : null;
}

export async function listStudents(db: Db): Promise<Student[]> {
  const rows = await db.query<StudentRow>("select * from students order by created_at");
  return rows.map(toStudent).sort((a, b) => a.name.localeCompare(b.name, "en"));
}

export async function addStudent(db: Db, input: string): Promise<Student> {
  const name = parseName(input);
  if (!name) throw new Error("A name has 1 to 60 characters.");
  const [row] = await db.query<StudentRow>("insert into students (name, code) values ($1, $2) returning *", [name, createCode()]);
  return toStudent(row!);
}

export async function renameStudent(db: Db, id: string, input: string): Promise<Student | null> {
  const name = parseName(input);
  if (!name || !uuid.test(id)) return null;
  const [row] = await db.query<StudentRow>("update students set name = $2 where id = $1 returning *", [id, name]);
  return row ? toStudent(row) : null;
}

export async function findStudentByCode(db: Db, input: string): Promise<Student | null> {
  const code = normalizeCode(input);
  if (!code) return null;
  const [row] = await db.query<StudentRow>("select * from students where code = $1 and removed_at is null", [code]);
  return row ? toStudent(row) : null;
}

/** Former students too. Null for an id that is not a student's. */
export async function findStudent(db: Db, id: string) {
  if (!uuid.test(id)) return null;
  const [row] = await db.query<StudentRow>("select * from students where id = $1", [id]);
  return row ? toStudent(row) : null;
}

export async function renewCode(db: Db, id: string): Promise<Student | null> {
  if (!uuid.test(id)) return null;
  return db.transaction(async tx => {
    const [row] = await tx.query<StudentRow>("update students set code = $2 where id = $1 returning *", [id, createCode()]);
    if (!row) return null;
    await tx.query("delete from sessions where student_id = $1", [id]);
    return toStudent(row);
  });
}

/** A restored student gets a new code: the old link stays dead. */
export async function setRemoved(db: Db, id: string, removed: boolean): Promise<Student | null> {
  if (!uuid.test(id)) return null;
  return db.transaction(async tx => {
    const [row] = removed
      ? await tx.query<StudentRow>("update students set removed_at = now() where id = $1 and removed_at is null returning *", [id])
      : await tx.query<StudentRow>("update students set removed_at = null, code = $2 where id = $1 and removed_at is not null returning *", [id, createCode()]);
    if (!row) return findStudent(tx, id);
    await tx.query("delete from sessions where student_id = $1", [id]);
    return toStudent(row);
  });
}
