import "server-only";
import { recordId } from "@/lib/sync/store";
import { equalValue, resolve } from "@/lib/sync/resolve";
import type { SyncChange, SyncItem, SyncRequest, SyncResponse } from "@/types/sync";
import type { Db } from "./db";

const maxWorks = 500;
/** Kept of each work: this many ordinary copies and this many from a disagreement of devices. */
const kept = 20;
const between = 10 * 60 * 1000;
// The first half of a two-part lock key, so it never meets the other locks.
const lockSpace = 2;

type Meta = Pick<SyncItem, "kind" | "key" | "version">;

async function readWorks(db: Db, studentId: string, ids: string[]) {
  if (!ids.length) return new Map<string, SyncItem>();
  const rows = await db.query<SyncItem>(
    `select kind, key, version, value from works
     where student_id = $1 and kind || ':' || key in (select json_array_elements_text($2::json))`,
    [studentId, JSON.stringify(ids)]);
  return new Map(rows.map(row => [recordId(row), row]));
}

/** The spare copy, for when the wrong version has won. */
async function keep(db: Db, studentId: string, row: SyncItem | SyncChange, version: number, conflict: boolean, now: Date) {
  const work = [studentId, row.kind, row.key];
  if (conflict) {
    // A device that waits to take the newer text sends its old one again and again:
    // the repeats must not push the other copies out.
    const [last] = await db.query<{ value: unknown }>(
      "select value from work_history where student_id = $1 and kind = $2 and key = $3 and conflict order by id desc limit 1", work);
    if (last && equalValue(last.value, row.value)) return;
  } else {
    // A student who types changes the version every few seconds.
    const [last] = await db.query<{ saved_at: Date }>(
      "select saved_at from work_history where student_id = $1 and kind = $2 and key = $3 order by id desc limit 1", work);
    if (last && now.getTime() - last.saved_at.getTime() < between) return;
  }
  await db.query(
    "insert into work_history (student_id, kind, key, version, value, conflict, saved_at) values ($1, $2, $3, $4, $5::json, $6, $7)",
    [...work, version, JSON.stringify(row.value), conflict, now]);
  await db.query(
    `delete from work_history where id in (
       select id from work_history where student_id = $1 and kind = $2 and key = $3 and conflict = $4 order by id desc offset $5)`,
    [...work, conflict, kept]);
}

/**
 * The changes must be of different works. Null when the student would have too many works.
 * Versions known from another database: nothing is read or saved, the browser starts again without them.
 * studentId comes from the session, never from the request.
 */
export async function syncWorks(db: Db, studentId: string, request: SyncRequest, now = new Date()): Promise<SyncResponse | null> {
  return db.transaction(async tx => {
    // The phone and the laptop can come at the same moment.
    await tx.query("select pg_advisory_xact_lock($1, hashtext($2))", [lockSpace, studentId]);
    let database: string | undefined;
    if (request.database !== undefined) {
      database = (await tx.query<{ id: string }>("select id from database_id"))[0]!.id;
      if (request.database !== database && Object.keys(request.known).length) return { database, items: [] };
    }
    const meta = await tx.query<Meta>("select kind, key, version from works where student_id = $1", [studentId]);
    const stored = new Set(meta.map(recordId));
    if (stored.size + request.changes.filter(change => !stored.has(recordId(change))).length > maxWorks) return null;

    const newer = meta.filter(row => row.version > (request.known[recordId(row)] ?? 0)).map(recordId);
    const items = await readWorks(tx, studentId, [...new Set([...newer, ...request.changes.map(recordId)])]);

    for (const change of request.changes) {
      const id = recordId(change);
      const current = items.get(id) ?? null;
      const { item, replaced, lost } = resolve(current, change);
      if (lost) await keep(tx, studentId, lost, lost.base, true, now);
      if (replaced) await keep(tx, studentId, replaced, replaced.version, change.base !== replaced.version, now);
      if (item !== current) {
        await tx.query(
          `insert into works (student_id, kind, key, version, value, updated_at) values ($1, $2, $3, $4, $5::json, $6)
           on conflict (student_id, kind, key) do update set version = excluded.version, value = excluded.value, updated_at = excluded.updated_at`,
          [studentId, item.kind, item.key, item.version, JSON.stringify(item.value), now]);
      }
      items.set(id, item);
    }
    return { ...(database && { database }), items: [...items.values()] };
  });
}
