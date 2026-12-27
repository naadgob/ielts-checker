import { PGlite } from "@electric-sql/pglite";
import { beforeAll, expect, it, vi } from "vitest";
import { emptyDraft } from "@/lib/storage";
import { createSyncEngine } from "@/lib/sync/engine";
import { allSent, clearStudent, syncStore } from "@/lib/sync/store";
import type { SyncChange, SyncRequest } from "@/types/sync";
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

it("restores both tasks, owners, phrases, versions and content together", async () => {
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

/** A browser of the student; its database can be swapped, as after a restore. */
function browser(student: string, first: Db) {
  const storage = memory(), store = syncStore(storage, student);
  const page = { db: first, requests: [] as SyncRequest[], synced: 0 };
  const engine = createSyncEngine({
    store, now: Date.now, onSynced: () => { page.synced++; },
    send: async request => {
      page.requests.push(request);
      const answer = await syncWorks(page.db, student, request);
      return { status: 200, json: async () => answer };
    },
  });
  const write = (essay: string, time: number) => storage.setItem(`ielts:v2:${student}:draft:crime-1`,
    JSON.stringify({ ...emptyDraft("crime-1", new Date(time)), essay }));
  const essay = () => (store.snapshot().entries.get("draft:crime-1")?.value as { essay: string } | undefined)?.essay;
  /** Until the server has really answered: the first answer of another database only starts the exchange again. */
  const sync = async () => {
    const before = page.synced;
    await engine.run();
    await vi.waitFor(() => expect(page.synced).toBeGreaterThan(before));
  };
  return { page, storage, engine, write, essay, sync };
}
const essays = async (target: Db, student: string) => (await target.query<{ essay: string }>(
  "select value->>'essay' as essay from works where student_id = $1", [student])).map(row => row.essay);

it("027: a browser ahead of a restored database sends its newer text again before it can be cleared", async () => {
  const { id } = await addStudent(db, "Restore");
  const phone = browser(id, db);
  phone.write("before backup", 1000);
  await phone.sync();
  // The first exchange of a new browser needs one request.
  expect(phone.page.requests).toHaveLength(1);
  await withCopy(async target => {
    phone.write("after backup", 2000);
    await phone.sync();
    phone.page.db = target;
    phone.page.requests = [];
    await phone.engine.run();
    // The first answer confirms nothing, so signing out cannot clear the browser.
    expect(allSent(id, phone.storage)).toBe(false);
    expect(clearStudent(id, phone.storage)).toBe(false);
    await vi.waitFor(() => expect(allSent(id, phone.storage)).toBe(true));
    expect(phone.page.requests).toHaveLength(2);
    expect(await essays(target, id)).toEqual(["after backup"]);
    expect(clearStudent(id, phone.storage)).toBe(true);
    phone.engine.dispose();
  });
});

it("027: equal version numbers of different texts are not taken for the same work after a restore", async () => {
  const { id } = await addStudent(db, "Same number");
  const phone = browser(id, db), laptop = browser(id, db);
  phone.write("base", 1000);
  await phone.sync();
  await withCopy(async target => {
    phone.write("phone, version 2", 3000);
    await phone.sync();
    phone.page.db = laptop.page.db = target;
    laptop.write("laptop, version 2", 2000);
    await laptop.sync();
    expect(await target.query("select version from works where student_id = $1", [id])).toEqual([{ version: 2 }]);
    await phone.sync();
    await laptop.sync();
    expect(await essays(target, id)).toEqual(["phone, version 2"]);
    expect([phone.essay(), laptop.essay()]).toEqual(["phone, version 2", "phone, version 2"]);
    expect(await target.query("select value->>'essay' as essay from work_history where student_id = $1 and conflict and version = 2", [id]))
      .toEqual([{ essay: "laptop, version 2" }]);
    phone.engine.dispose();
    laptop.engine.dispose();
  });
});

it("027: a tab opened before the update gets the answer it understands", async () => {
  const { id } = await addStudent(db, "Old tab");
  expect(Object.keys((await save(db, id, draft("crime-1", "x", 0)))!)).toEqual(["items"]);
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

it("027: the copy is read in one snapshot, and a write during it does not get in", async () => {
  const a = await addStudent(db, "First");
  const b = await addStudent(db, "Second");
  await db.query("update students set created_at='2000-01-01 GMT' where id=$1", [a.id]);
  await db.query("update students set created_at='2000-01-02 GMT' where id=$1", [b.id]);
  for (const { id } of [a, b]) await save(db, id, draft("crime-1", "old", 0));
  let writes: Promise<unknown> | undefined;
  const isolation: unknown[] = [];
  const source: Db = {
    ...db,
    transaction: run => db.transaction(tx => run({
      ...tx,
      async query<T>(sql: string, params?: unknown[]) {
        const rows = await tx.query<T>(sql, params);
        if (params?.[0] === a.id && sql.includes("from works")) {
          // PGlite has one connection and holds these back. On a server the isolation level does that.
          writes = Promise.all([a, b].map(({ id }) => save(db, id, draft("crime-1", "new", 1))));
          isolation.push(...await tx.query("show transaction_isolation"));
        }
        return rows;
      },
    })),
  };
  const copy = await new Response(backupStream(source)).json();
  await writes;
  expect(isolation).toEqual([{ transaction_isolation: "repeatable read" }]);
  expect(copy.students.slice(0, 2)).toMatchObject([
    { id: a.id, works: [{ value: { essay: "old" } }] },
    { id: b.id, works: [{ value: { essay: "old" } }] },
  ]);
  expect([await essays(db, a.id), await essays(db, b.id)]).toEqual([["new"], ["new"]]);
});

it("027: times keep their microseconds through a copy and a restore", async () => {
  const { id } = await addStudent(db, "Precision");
  await save(db, id, draft("crime-1", "x", 0));
  await db.query("update students set created_at='2026-01-01 00:00:00.123456+00', removed_at='2026-01-02 05:00:00.000001+05' where id=$1", [id]);
  await db.query("update works set updated_at='2026-01-01 00:00:00.654321+00' where student_id=$1", [id]);
  const times = `select s.created_at::text as a, s.removed_at::text as b, w.updated_at::text as c
    from students s join works w on w.student_id = s.id where s.id=$1`;
  const before = await db.query(times, [id]);
  expect(JSON.stringify(before)).toContain(".123456");
  await withCopy(async target => {
    await target.query("select set_config('timezone', $1, false)", [(await db.query<{ TimeZone: string }>("show timezone"))[0]!.TimeZone]);
    expect(await target.query(times, [id])).toEqual(before);
  });
});
