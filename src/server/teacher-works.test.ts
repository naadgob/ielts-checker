import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { emptyDraft } from "@/lib/storage";
import type { Draft } from "@/types/draft";
import type { SyncChange } from "@/types/sync";
import { restore } from "../../scripts/restore.mjs";
import { codeAlphabet } from "./auth/codes";
import { backupStream } from "./backup";
import { getDb, type Db } from "./db";
import { addStudent, setRemoved, type Student } from "./students";
import { studentWork, studentWorks, workSummaries } from "./teacher-works";
import { syncWorks } from "./works";

let db: Db;
let anna: Student, boris: Student;
beforeAll(async () => {
  process.env.DATABASE_URL = "pglite:memory";
  db = await getDb();
});
beforeEach(async () => {
  await db.query("delete from students");
  anna = await addStudent(db, "Anna");
  boris = await addStudent(db, "Boris");
});

const topic = () => "crime";
const day = (number: number) => new Date(Date.UTC(2026, 11, number, 12));
const draft = (key: string, patch: Partial<Draft> = {}, at = 1): Draft => ({ ...emptyDraft(key, day(at)), ...patch });

async function save(student: Student, value: Draft, base = 0, at = day(1)) {
  const change: SyncChange = { kind: "draft", key: value.questionId, base, value };
  await syncWorks(db, student.id, { student: student.id, known: {}, changes: [change] }, at);
}
async function raw(student: Student, key: string, value: unknown, kind = "draft") {
  await db.query("insert into works (student_id, kind, key, version, value, updated_at) values ($1, $2, $3, 1, $4::json, $5)",
    [student.id, kind, key, JSON.stringify(value), day(20)]);
}

describe("the teacher's view of the work", () => {
  it("counts essays and the time of the last written draft, without texts", async () => {
    await save(anna, draft("crime-1", { essay: "My secret essay" }, 3));
    await save(anna, draft("crime-2", { analysis: { subject: "crime", keyIssue: "", position: "" } }, 5));
    await save(anna, draft("crime-3", {}, 9));
    await save(anna, draft("crime-4", { essay: " \n " }, 9));
    const summaries = await workSummaries(db);
    expect(Object.fromEntries(summaries)).toEqual({ [anna.id]: { essays: 1, last: day(5).toISOString() } });
    expect(JSON.stringify([...summaries])).not.toContain("secret");
  });

  it("lists the last work first, leaves empty drafts out and names the step", async () => {
    const empty = emptyDraft("x", day(1));
    await save(anna, draft("a", { essay: "One two — three." }, 2));
    await save(anna, draft("b", { ideaNotes: { idea: "free school" } }, 4));
    await save(anna, draft("c", { plan: { ...empty.plan, introduction: { paraphrase: "p", position: "" } }, ideaNotes: { idea: "x" } }, 3));
    await save(anna, draft("d", { analysis: { subject: "s", keyIssue: "", position: "" } }, 1));
    await save(anna, draft("e", {}, 9));
    const result = (await studentWorks(db, anna.id))!;
    expect(result.works.map(work => [work.questionId, work.words, work.step])).toEqual([
      ["b", 0, "Ideas"], ["c", 0, "Plan"], ["a", 3, null], ["d", 0, "Question"],
    ]);
    expect((await studentWorks(db, boris.id))!.works).toEqual([]);
  });

  it("lists an erased essay while an earlier version is kept", async () => {
    await save(anna, draft("crime-1", { essay: "It was long." }, 1));
    await save(anna, draft("crime-1", {}, 2), 1, day(2));
    await save(anna, draft("crime-2", {}, 3));
    const result = (await studentWorks(db, anna.id))!;
    expect(result.works).toMatchObject([{ questionId: "crime-1", essay: false, erased: true, words: 0 }]);
    expect((await studentWork(db, anna.id, "crime-1", topic))!.versions.map(version => version.essay)).toEqual(["It was long."]);
  });

  it("skips a broken record and takes the time of the record for a bad one", async () => {
    await save(anna, draft("good", { essay: "fine" }, 2));
    await raw(anna, "broken", { questionId: "broken", essay: 5 });
    await raw(anna, "nothing", null);
    await raw(anna, "moved", draft("other", { essay: "x" }));
    await raw(anna, "bad-time", { ...draft("bad-time", { essay: "late" }), updatedAt: "yesterday" });
    await raw(anna, "good", { questionId: "good" }, "review");
    const result = (await studentWorks(db, anna.id))!;
    expect(result.works.map(work => [work.questionId, work.updatedAt])).toEqual([
      ["bad-time", day(20).toISOString()], ["good", day(2).toISOString()],
    ]);
    expect((await workSummaries(db)).get(anna.id)!.essays).toBe(2);
    expect(await studentWork(db, anna.id, "broken", topic)).toBeNull();
    expect((await studentWork(db, anna.id, "good", topic))!.review).toBeNull();
  });

  it("opens a work with its phrases, and nothing for a foreign or odd id", async () => {
    await save(anna, draft("crime-1", { essay: "Mine" }));
    await raw(anna, "crime", ["a criminal record"], "phrases");
    const work = (await studentWork(db, anna.id, "crime-1", topic))!;
    expect([work.draft.essay, work.phrases, work.versions]).toEqual(["Mine", ["a criminal record"], []]);
    // A former student's work stays open to the teacher.
    await setRemoved(db, anna.id, true);
    expect(await studentWork(db, anna.id, "crime-1", topic)).not.toBeNull();
    for (const [id, question] of [[boris.id, "crime-1"], ["nobody", "crime-1"], [anna.id, "a\0"], [anna.id, "%00"],
      ["00000000-0000-0000-0000-000000000000", "crime-1"]] as const) {
      expect(await studentWork(db, id, question, topic)).toBeNull();
    }
    expect(await studentWorks(db, "nobody")).toBeNull();
  });

  it("shows earlier essays newest first, without repeats or empty ones", async () => {
    const essays = ["", "first", "second", "second", "third"];
    for (const [version, essay] of essays.entries()) {
      // Far enough apart that every replaced copy is kept.
      await save(anna, draft("crime-1", { essay }, version + 1), version, day(version + 1));
    }
    // Another device that has not seen the newer text.
    await save(anna, draft("crime-1", { essay: "from the phone" }, 4), 1, day(10));
    const work = (await studentWork(db, anna.id, "crime-1", topic))!;
    expect(work.draft.essay).toBe("third");
    expect(work.versions.map(item => [item.essay, item.otherDevice])).toEqual([
      ["from the phone", true], ["second", false], ["first", false],
    ]);
  });
});

async function read() {
  return new Response(backupStream(db, day(27))).text();
}
const works = () => db.query("select student_id, kind, key, version, value::text as value, updated_at from works order by 1, 2, 3");

async function restoreInto(text: string) {
  const { PGlite } = await import("@electric-sql/pglite");
  const { migrate } = await import("./db/migrations");
  const client = new PGlite();
  const query = (sql: string, params?: unknown[]) => client.query(sql, params);
  const target: Db = { query: async <T>(sql: string, params?: unknown[]) => (await client.query<T>(sql, params)).rows, transaction: run => run(target) };
  await migrate(target);
  return { client, target, result: await restore(query, JSON.parse(text)) };
}

describe("the copy of all work", () => {
  it("has no codes and comes back into an empty database character by character", async () => {
    const odd = "zero \u0000 half \ud83d pair 😀 quote \" line\nend";
    await save(anna, draft("crime-1", { essay: odd }));
    await raw(anna, "crime", [odd], "phrases");
    await setRemoved(db, boris.id, true);
    const text = await read();
    const codes = await db.query<{ code: string }>("select code from students");
    for (const { code } of codes) expect(text).not.toContain(code);
    const copy = JSON.parse(text);
    expect(Object.keys(copy.students[0])).toEqual(["id", "name", "createdAt", "removedAt", "works", "submissions"]);
    expect([copy.format, copy.createdAt, copy.students.length]).toEqual([1, day(27).toISOString(), 2]);

    const { client, target, result } = await restoreInto(text);
    expect(result).toEqual({ students: 2, works: 2 });
    expect(await target.query("select student_id, kind, key, version, value::text as value, updated_at from works order by 1, 2, 3"))
      .toEqual(await works());
    const students = "select id, name, created_at, removed_at from students order by id";
    expect(await target.query(students)).toEqual(await db.query(students));
    const fresh = await target.query<{ code: string }>("select code from students");
    for (const { code } of fresh) {
      expect(code).toMatch(new RegExp(`^[${codeAlphabet}]{12}$`));
      expect(codes.map(row => row.code)).not.toContain(code);
    }
    await expect(restore((sql, params) => client.query(sql, params), copy)).rejects.toThrow("already has students");
    expect((await target.query("select 1 from works")).length).toBe(2);
  });

  it("restores nothing from a copy with a bad part", async () => {
    await save(anna, draft("crime-1", { essay: "x" }));
    const copy = JSON.parse(await read());
    copy.students[1].works = [{ kind: "draft", key: "k", version: "no", value: 1, updatedAt: day(1) }];
    const { client, target } = await restoreInto(`{"format":1,"students":[]}`);
    await expect(restore((sql, params) => client.query(sql, params), copy)).rejects.toThrow();
    // Force a failure during insertion, after the structure check and first write.
    const identity = await target.query("select id from database_id");
    const duplicate = { ...copy, students: [copy.students[0], copy.students[0]] };
    await expect(restore((sql, params) => client.query(sql, params), duplicate)).rejects.toThrow();
    expect(await target.query("select id from database_id")).toEqual(identity);
    expect(await target.query("select * from students")).toEqual([]);
    await expect(restore((sql, params) => client.query(sql, params), { students: [] })).rejects.toThrow("not a copy");
  });

  it("breaks off when the database fails in the middle", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    await save(anna, draft("crime-1", { essay: "x" }));
    let calls = 0;
    const failing: Db = { ...db, transaction: run => db.transaction(tx => run({
      ...tx, query: (sql, params) => ++calls === 4 ? Promise.reject(new Error("gone")) : tx.query(sql, params),
    })) };
    await expect(new Response(backupStream(failing, day(27))).text()).rejects.toThrow("Backup failed");
    log.mockRestore();
  });
});

it("shows a Task 1 work, and keeps it through a copy and a restore", async () => {
  const id = "task1-museums";
  const value = draft(id, { essay: "The chart gives information about museums." });
  await save(anna, value);
  const phrases: SyncChange = { kind: "phrases", key: id, base: 0, value: ["rose from"] };
  await syncWorks(db, anna.id, { student: anna.id, known: {}, changes: [phrases] }, day(1));
  const work = await studentWork(db, anna.id, id, () => id);
  expect(work).toMatchObject({ draft: { essay: value.essay }, phrases: ["rose from"] });

  const copy = JSON.parse(await new Response(backupStream(db)).text());
  const { PGlite } = await import("@electric-sql/pglite");
  const { migrate } = await import("./db/migrations");
  const client = new PGlite();
  const target: Db = { query: async <T>(sql: string, params?: unknown[]) => (await client.query<T>(sql, params)).rows, transaction: run => run(target) };
  await migrate(target);
  await restore((sql, params) => client.query(sql, params), copy);
  const all = "select kind, key, version, value::text as value from works order by student_id, kind, key";
  expect(await target.query(all)).toEqual(await db.query(all));
  expect((await studentWork(target, anna.id, id, () => id))?.draft).toEqual(work!.draft);
});
