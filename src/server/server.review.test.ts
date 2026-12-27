import { PGlite } from "@electric-sql/pglite";
import { beforeAll, expect, it } from "vitest";
import { emptyDraft } from "@/lib/storage";
import { allSent, clearStudent, syncStore } from "@/lib/sync/store";
import type { SyncChange } from "@/types/sync";
import { restore } from "../../scripts/restore.mjs";
import { backupStream } from "./backup";
import { getDb, type Db } from "./db";
import { migrate } from "./db/migrations";
import { LimitReached } from "./review";
import { limitedSource, siteLimit } from "./review/limit";
import { addStudent, setRemoved } from "./students";
import { syncWorks } from "./works";

let db: Db;
beforeAll(async () => {
  process.env.DATABASE_URL = "pglite:memory";
  db = await getDb();
});

function draft(key: string, essay: string, base: number): SyncChange {
  return { kind: "draft", key, base, value: { ...emptyDraft(key, new Date(1000 + base)), essay } };
}
function save(source: Db, student: string, ...changes: SyncChange[]) {
  return syncWorks(source, student, { student, known: {}, changes });
}

async function withCopy(run: (target: Db) => Promise<void>) {
  const copy = await new Response(backupStream(db)).json();
  const client = new PGlite();
  try {
    const target: Db = {
      query: async <T>(sql: string, params?: unknown[]) => (await client.query<T>(sql, params)).rows,
      transaction: fn => client.transaction(tx => fn({
        query: async <T>(sql: string, params?: unknown[]) => (await tx.query<T>(sql, params)).rows,
        transaction: () => { throw Error("Unexpected nested transaction"); },
      })),
    };
    await migrate(target);
    await restore((sql, params) => client.query(sql, params), copy);
    await run(target);
  } finally {
    await client.close();
  }
}

it("restores both tasks, owners, phrases, versions and content together to millisecond precision", async () => {
  const a = await addStudent(db, "Алия");
  const b = await addStudent(db, "Tim");
  for (const person of [a, b]) {
    await save(db, person.id, draft("crime-1", "first", 0));
    await save(db, person.id, draft("crime-1", person.name + "\n“second”", 1),
      draft("task1-museums", person.name + " 📈", 0),
      { kind: "phrases", key: "task1-museums", base: 0, value: ["rose by"] });
  }
  await setRemoved(db, b.id, true);
  await db.query("insert into content_items values ('topic','crime',null,true,2,now())");
  await withCopy(async target => {
    for (const sql of [
      "select id,name,created_at,removed_at from students order by id",
      "select * from works order by student_id,kind,key",
      "select * from content_items order by kind,id",
    ]) expect(await target.query(sql)).toStrictEqual(await db.query(sql));
    const codes = "select code from students";
    const old = await db.query(codes);
    for (const row of await target.query(codes)) expect(old).not.toContainEqual(row);
  });
});

it("replays a lost acknowledgement after the other device has edited the same draft", async () => {
  const { id } = await addStudent(db, "Offline");
  const pending = draft("crime-1", "offline", 0);
  await save(db, id, pending);
  await save(db, id, draft("crime-1", "second device", 1));
  const replay = await save(db, id, pending);
  expect(replay?.items).toMatchObject([{ version: 2, value: { essay: "second device" } }]);
  expect(await db.query("select value->>'essay' as essay from work_history where student_id=$1 and conflict", [id]))
    .toEqual([{ essay: "offline" }]);
});

function memory(): Storage {
  const rows = new Map<string, string>();
  return {
    get length() { return rows.size; }, clear: () => rows.clear(),
    getItem: key => rows.get(key) ?? null, setItem: (key, value) => { rows.set(key, value); },
    removeItem: key => { rows.delete(key); }, key: index => [...rows.keys()][index] ?? null,
  };
}

it("reproduces 027: a browser ahead of a restored database can clear the only newer copy", async () => {
  const { id } = await addStudent(db, "Restore");
  await save(db, id, draft("crime-1", "before backup", 0));
  await withCopy(async target => {
    const storage = memory();
    const store = syncStore(storage, id);
    const later = await save(db, id, draft("crime-1", "after backup", 1));
    expect(store.apply(later!.items[0]!, undefined, false)).toBe(true);
    const { known, changes } = store.snapshot();
    expect(known).toEqual({ "draft:crime-1": 2 });
    expect(changes).toEqual([]);
    expect(await syncWorks(target, id, { student: id, known, changes })).toEqual({ items: [] });
    expect(allSent(id, storage)).toBe(true);
    expect(clearStudent(id, storage)).toBe(true);
    expect(storage.length).toBe(0);
    expect((await save(target, id))?.items).toMatchObject([{ value: { essay: "before backup" } }]);
  });
});

it("admits only one of two different students for the last site check, then releases it on timeout", async () => {
  const students = await Promise.all(["A", "B", "Seed"].map(name => addStudent(db, name)));
  await db.query(`insert into review_checks (student_id,at,input_tokens,output_tokens)
    select $1,now(),1,1 from generate_series(1,$2::int)`, [students[2]!.id, siteLimit - 1]);
  const timeout = new Error("timeout");
  let release!: () => void;
  const waiting = new Promise<void>(resolve => { release = resolve; });
  const input = { question: "Test", essay: "Synthetic" };
  const results = await Promise.all(students.slice(0, 2).map(async student => {
    try {
      return await limitedSource(db, student.id, () => ({
        id: "ai", async run() { await waiting; throw timeout; },
      })).run(input);
    } catch (error) {
      release();
      return error;
    }
  }));
  expect(results).toContain(timeout);
  expect(results.some(error => error instanceof LimitReached)).toBe(true);
  await limitedSource(db, students[0]!.id, spent => ({
    id: "ai", async run() {
      spent({ input_tokens: 1, output_tokens: 1 });
      return { ...input, answer: null };
    },
  })).run(input);
  expect(await db.query("select count(*)::int as total from review_checks")).toEqual([{ total: siteLimit }]);
});

it("reproduces 027: writes during export can yield a combination that never existed", async () => {
  const a = await addStudent(db, "First");
  const b = await addStudent(db, "Second");
  await db.query("update students set created_at='2000-01-01 GMT' where id=$1", [a.id]);
  await db.query("update students set created_at='2000-01-02 GMT' where id=$1", [b.id]);
  for (const { id } of [a, b]) await save(db, id, draft("crime-1", "old", 0));
  const source: Db = {
    ...db,
    async query<T>(sql: string, params?: unknown[]) {
      const rows = await db.query<T>(sql, params);
      if (params?.[0] === a.id && sql.includes("from works")) {
        for (const { id } of [a, b]) await save(db, id, draft("crime-1", "new", 1));
      }
      return rows;
    },
  };
  const copy = await new Response(backupStream(source)).json();
  expect(copy.students.slice(0, 2)).toMatchObject([
    { id: a.id, works: [{ value: { essay: "old" } }] },
    { id: b.id, works: [{ value: { essay: "new" } }] },
  ]);
});

it("reproduces 027: timestamps below one millisecond do not survive the round trip", async () => {
  const { id } = await addStudent(db, "Precision");
  await db.query("update students set created_at='2026-01-01 00:00:00.123456+00' where id=$1", [id]);
  const micros = "select to_char(created_at, 'US') as us from students where id=$1";
  expect(await db.query(micros, [id])).toEqual([{ us: "123456" }]);
  await withCopy(async target => {
    expect(await target.query(micros, [id])).toEqual([{ us: "123000" }]);
  });
});
