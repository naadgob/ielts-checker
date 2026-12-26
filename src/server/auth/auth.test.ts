import { beforeAll, describe, expect, it } from "vitest";
import { getDb, type Db } from "../db";
import { addStudent } from "../students";
import { checkPassword } from "./password";
import {
  createTeacherSession, deleteSession, findStudentByToken, isTeacherToken, signInWithCode, studentHash,
} from "./sessions";

const password = "correct horse battery";
const day = 24 * 60 * 60 * 1000;
const minute = 60 * 1000;

let db: Db;
beforeAll(async () => {
  process.env.DATABASE_URL = "pglite:memory";
  db = await getDb();
});

async function signIn(name: string, now?: Date) {
  const student = await addStudent(db, name);
  return (await signInWithCode(db, student.code, now))!;
}

describe("sessions", () => {
  it("signs in, rejects a forged cookie and signs out; the cookie is not stored", async () => {
    const { token, student } = await signIn("Anna");
    expect((await findStudentByToken(db, token))?.id).toBe(student.id);
    expect(await findStudentByToken(db, token + "x")).toBeNull();
    expect(await findStudentByToken(db, studentHash(token))).toBeNull();
    const rows = await db.query<{ token_hash: string }>("select * from sessions");
    expect(JSON.stringify(rows)).not.toContain(token);
    expect(rows.map(row => row.token_hash)).toContain(studentHash(token));
    await deleteSession(db, studentHash(token));
    expect(await findStudentByToken(db, token)).toBeNull();
  });

  it("expires after 365 days and deletes expired sessions at the next sign-in", async () => {
    const start = new Date("2025-01-01T00:00:00Z");
    const { token } = await signIn("Boris", start);
    expect(await findStudentByToken(db, token, new Date(start.getTime() + 364 * day))).not.toBeNull();
    const later = new Date(start.getTime() + 365 * day);
    expect(await findStudentByToken(db, token, later)).toBeNull();
    await signIn("Kate", later);
    expect(await db.query("select 1 from sessions where token_hash = $1", [studentHash(token)])).toEqual([]);
  });

  it("does not let a student in as the teacher or the other way round", async () => {
    const { token } = await signIn("Oleg");
    const teacher = await createTeacherSession(db, password);
    expect(await isTeacherToken(db, teacher, password)).toBe(true);
    expect(await isTeacherToken(db, token, password)).toBe(false);
    expect(await findStudentByToken(db, teacher)).toBeNull();
  });

  it("closes the teacher session after 30 days or with a new password", async () => {
    const teacher = await createTeacherSession(db, password);
    expect(await isTeacherToken(db, teacher, "another long password")).toBe(false);
    expect(await isTeacherToken(db, teacher, password, new Date(Date.now() + 29 * day))).toBe(true);
    expect(await isTeacherToken(db, teacher, password, new Date(Date.now() + 31 * day))).toBe(false);
  });
});

describe("teacher password", () => {
  const start = Date.parse("2026-01-01T00:00:00Z");
  const at = (minutes: number) => new Date(start + minutes * minute);

  it("is refused after 10 failures for 15 minutes, only from that address", async () => {
    for (let i = 0; i < 10; i++) expect(await checkPassword(db, "1.1.1.1", "wrong", password, at(0))).toBe("wrong");
    expect(await checkPassword(db, "1.1.1.1", password, password, at(1))).toBe("blocked");
    expect(await checkPassword(db, "2.2.2.2", password, password, at(1))).toBe("ok");
    expect(await checkPassword(db, "1.1.1.1", password, password, at(16))).toBe("ok");
    expect(JSON.stringify(await db.query("select * from login_failures"))).not.toContain("1.1.1.1");
  });

  it("holds the limit for parallel tries and forgets records after a day", async () => {
    const results = await Promise.all(Array.from({ length: 15 }, () => checkPassword(db, "3.3.3.3", "wrong", password, at(100))));
    expect(results.filter(result => result === "wrong")).toHaveLength(10);
    await checkPassword(db, "4.4.4.4", password, password, at(100 + 25 * 60));
    expect(await db.query("select * from login_failures")).toEqual([]);
  });
});
