import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { emptyDraft } from "@/lib/storage";
import type { SyncChange } from "@/types/sync";
import { getDb, type Db } from "./db";
import { addStudent, type Student } from "./students";
import { syncWorks } from "./works";

let db: Db;
let anna: Student;
beforeAll(async () => {
  process.env.DATABASE_URL = "pglite:memory";
  db = await getDb();
  anna = await addStudent(db, "Anna");
});
beforeEach(async () => {
  await db.query("delete from work_history");
  await db.query("delete from works");
});

const start = Date.parse("2026-01-01T00:00:00Z");
const minute = 60_000;
/** A typing student: every save is based on the version before it. */
async function save(essay: string, base: number, at: number) {
  const change: SyncChange = {
    kind: "draft", key: "crime-1", base, value: { ...emptyDraft("crime-1", new Date(start + at)), essay },
  };
  await syncWorks(db, anna.id, { student: anna.id, known: {}, changes: [change] }, new Date(start + at));
}
const count = async (conflict: boolean) => (await db.query<{ count: number }>(
  "select count(*)::int as count from work_history where conflict = $1", [conflict]))[0]!.count;

describe("the spare copies", () => {
  it("keeps one ordinary copy for 30 edits in a minute, and the next after 10 minutes", async () => {
    await save("0", 0, 0);
    for (let version = 1; version <= 30; version++) await save(String(version), version, version * 2000);
    expect(await count(false)).toBe(1);
    await save("later", 31, 12 * minute);
    expect(await count(false)).toBe(2);
  });

  it("always keeps a disagreement, and no more than 20 of each kind", async () => {
    await save("0", 0, 0);
    for (let version = 1; version <= 25; version++) await save("ordinary " + version, version, version * 11 * minute);
    const end = 26 * 11 * minute;
    // An old base: another device has not seen the newer text.
    for (let i = 0; i < 25; i++) await save("conflict " + i, 1, end + i);
    expect([await count(false), await count(true)]).toEqual([20, 20]);
    const kept = await db.query<{ essay: string }>("select value->>'essay' as essay from work_history where conflict order by id");
    expect(kept[19]!.essay).toBe("conflict 23");
  });

  it("does not repeat the copy that a waiting device sends again", async () => {
    await save("0", 0, 0);
    await save("newer", 1, 2000);
    for (let i = 0; i < 5; i++) await save("older", 0, 1000);
    expect(await count(true)).toBe(1);
  });

  it("goes away together with the student", async () => {
    const kate = await addStudent(db, "Kate");
    const change: SyncChange = { kind: "phrases", key: "crime", base: 0, value: ["a"] };
    await syncWorks(db, kate.id, { student: kate.id, known: {}, changes: [change] });
    await syncWorks(db, kate.id, { student: kate.id, known: {}, changes: [{ ...change, value: ["b"] }] });
    await db.query("delete from students where id = $1", [kate.id]);
    expect(await db.query("select * from works")).toEqual([]);
    expect(await db.query("select * from work_history")).toEqual([]);
  });
});
