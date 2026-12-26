import "server-only";
import type { Db } from "./index";

/** A released step never changes: add a new one at the end. */
export const steps: readonly (readonly string[])[] = [
  [
    `create table students (
      id uuid primary key default gen_random_uuid(),
      name text not null,
      code text not null unique,
      created_at timestamptz not null default now(),
      removed_at timestamptz
    )`,
    `create table sessions (
      token_hash text primary key,
      student_id uuid references students (id) on delete cascade,
      created_at timestamptz not null default now(),
      expires_at timestamptz not null
    )`,
    `create table login_failures (ip_hash text not null, at timestamptz not null)`,
    `create index login_failures_ip on login_failures (ip_hash, at)`,
  ],
];

export async function migrate(db: Db) {
  await db.transaction(async tx => {
    await tx.query("select pg_advisory_xact_lock($1)", [1804201801]);
    await tx.query("create table if not exists schema_version (version integer primary key)");
    const [row] = await tx.query<{ version: number | null }>("select max(version) as version from schema_version");
    for (let index = row?.version ?? 0; index < steps.length; index++) {
      for (const sql of steps[index]!) await tx.query(sql);
      await tx.query("insert into schema_version (version) values ($1)", [index + 1]);
    }
  });
}
