import { beforeAll, describe, expect, it } from "vitest";
import { codeAlphabet, createCode, formatCode, normalizeCode } from "./auth/codes";
import { findStudentByToken, signInWithCode } from "./auth/sessions";
import { getDb, type Db } from "./db";
import { addStudent, listStudents, parseName, renameStudent, renewCode, setRemoved } from "./students";

let db: Db;
beforeAll(async () => {
  process.env.DATABASE_URL = "pglite:memory";
  db = await getDb();
});

describe("code", () => {
  it("has 12 characters of the alphabet and is shown in fours", () => {
    expect(codeAlphabet).toBe("ABCDEFGHJKMNPQRSTUVWXYZ23456789");
    for (let i = 0; i < 200; i++) expect(createCode()).toMatch(/^[ABCDEFGHJKMNPQRSTUVWXYZ2-9]{12}$/);
    expect(formatCode("K7M4PX29TR6W")).toBe("K7M4-PX29-TR6W");
  });

  it("ignores case and hyphens", () => {
    expect(normalizeCode("k7m4px29tr6w")).toBe("K7M4PX29TR6W");
    expect(normalizeCode("K7M4-PX29-TR6W")).toBe("K7M4PX29TR6W");
    for (const wrong of ["", "unknown", "K7M4PX29TR6", "K7M4PX29TR6WW", "O7M4PX29TR6W"]) expect(normalizeCode(wrong)).toBeNull();
  });

  it("signs the same student in however it is typed", async () => {
    const anna = await addStudent(db, "Anna");
    const plain = await signInWithCode(db, anna.code.toLowerCase());
    const hyphens = await signInWithCode(db, formatCode(anna.code));
    expect(plain?.student.id).toBe(anna.id);
    expect(hyphens?.student.id).toBe(anna.id);
  });
});

describe("students", () => {
  it("renames a student without changing the personal link or existing session", async () => {
    const student = await addStudent(db, "Name before");
    const signedIn = (await signInWithCode(db, student.code))!;
    const renamed = { ...student, name: "Name after" };
    expect(await renameStudent(db, student.id, "  Name after  ")).toEqual(renamed);
    expect(await findStudentByToken(db, signedIn.token)).toMatchObject(renamed);
    expect((await signInWithCode(db, student.code))?.student).toEqual(renamed);
    for (const bad of ["", "  ", "a".repeat(61)]) {
      expect(await renameStudent(db, student.id, bad)).toBeNull();
    }
    expect(await renameStudent(db, "00000000-0000-0000-0000-000000000000", "Someone")).toBeNull();
    expect(await findStudentByToken(db, signedIn.token)).toMatchObject(renamed);
  });

  it("takes names of 1 to 60 characters without outer spaces", async () => {
    expect(parseName("  Anna  ")).toBe("Anna");
    expect(parseName("")).toBeNull();
    expect(parseName("   ")).toBeNull();
    expect(parseName(5)).toBeNull();
    expect(parseName("я".repeat(60))).toBe("я".repeat(60));
    expect(parseName("a".repeat(61))).toBeNull();
    await expect(addStudent(db, " ")).rejects.toThrow();
  });

  it("stores SQL in a name as text and lists by name", async () => {
    const name = "Robert'); DROP TABLE students;--";
    await addStudent(db, name);
    await addStudent(db, "Boris");
    const names = (await listStudents(db)).map(student => student.name);
    expect(names).toContain(name);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, "en")));
  });

  it.each([
    ["a new link", async (id: string) => renewCode(db, id)],
    ["removal and restoring", async (id: string) => { await setRemoved(db, id, true); return setRemoved(db, id, false); }],
  ])("after %s the old code and session fail, others work", async (_, change) => {
    const kate = await addStudent(db, "Kate");
    const oleg = await addStudent(db, "Oleg");
    const before = (await signInWithCode(db, kate.code))!;
    const other = (await signInWithCode(db, oleg.code))!;

    const after = (await change(kate.id))!;
    expect(after.code).not.toBe(kate.code);
    expect(await signInWithCode(db, kate.code)).toBeNull();
    expect(await findStudentByToken(db, before.token)).toBeNull();
    expect((await findStudentByToken(db, other.token))?.id).toBe(oleg.id);
    expect((await signInWithCode(db, after.code))?.student.id).toBe(kate.id);
  });

  it("keeps a removed student out until restored", async () => {
    const ira = await addStudent(db, "Ira");
    const removed = (await setRemoved(db, ira.id, true))!;
    expect(removed.removedAt).not.toBeNull();
    expect(await signInWithCode(db, ira.code)).toBeNull();
    expect((await setRemoved(db, ira.id, true))?.removedAt).toBe(removed.removedAt);
  });

  it("does not change the code when an active student is restored, and ignores unknown ids", async () => {
    const max = await addStudent(db, "Max");
    expect((await setRemoved(db, max.id, false))?.code).toBe(max.code);
    expect(await renewCode(db, "not-an-id")).toBeNull();
    expect(await setRemoved(db, "00000000-0000-0000-0000-000000000000", true)).toBeNull();
  });
});
