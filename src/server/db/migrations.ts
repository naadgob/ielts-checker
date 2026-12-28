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
  [
    // "json", not "jsonb": jsonb refuses \\u0000 and half an emoji, and one such essay would stop the sync for good.
    `create table works (
      student_id uuid not null references students (id) on delete cascade,
      kind text not null,
      key text not null,
      version integer not null,
      value json not null,
      updated_at timestamptz not null,
      primary key (student_id, kind, key)
    )`,
    `create table work_history (
      id bigint generated always as identity primary key,
      student_id uuid not null references students (id) on delete cascade,
      kind text not null,
      key text not null,
      version integer not null,
      value json not null,
      conflict boolean not null,
      saved_at timestamptz not null
    )`,
    `create index work_history_work on work_history (student_id, kind, key, conflict, id)`,
  ],
  [
    // The teacher's edits of content/. A null value only hides the file's entry.
    `create table content_items (
      kind text not null,
      id text not null,
      value json,
      hidden boolean not null default false,
      version integer not null,
      updated_at timestamptz not null,
      primary key (kind, id)
    )`,
    `create table content_history (
      id bigint generated always as identity primary key,
      kind text not null,
      item_id text not null,
      version integer not null,
      value json not null,
      saved_at timestamptz not null
    )`,
    `create index content_history_item on content_history (kind, item_id, id)`,
  ],
  [
    // One row for each paid AI check: the limits count them. Without tokens the check is still running.
    `create table review_checks (
      id bigint generated always as identity primary key,
      student_id uuid not null references students (id) on delete cascade,
      at timestamptz not null,
      input_tokens integer,
      output_tokens integer
    )`,
    `create index review_checks_at on review_checks (at)`,
  ],
  [
    // One row. Browsers compare it: after a restore the versions they know mean nothing.
    `create table database_id (id uuid primary key default gen_random_uuid())`,
    `insert into database_id default values`,
  ],
  [
    `create table submissions (
      id uuid primary key default gen_random_uuid(),
      student_id uuid not null references students (id) on delete cascade,
      question_id text not null,
      topic text not null,
      question text not null,
      essay text not null,
      submitted_at timestamptz not null,
      reviewed_at timestamptz
    )`,
    `create index submissions_student on submissions (student_id, question_id, submitted_at)`,
  ],
  [
    // The teacher's pictures for Task 1. The tasks in content_items name them by id.
    `create table pictures (
      id uuid primary key default gen_random_uuid(),
      type text not null,
      bytes bytea not null,
      created_at timestamptz not null
    )`,
  ],
  [
    // The check is kept for the second request: the browser only names it. Rows from before have none of this.
    // "essay" is "json" for the same reason as works.value.
    `alter table review_checks
      add column check_id uuid unique,
      add column question_id text,
      add column question text,
      add column essay json,
      add column bands json,
      add column analysis json,
      add column analysis_tries integer not null default 0,
      add column analysis_started_at timestamptz,
      add column analysis_input_tokens integer,
      add column analysis_output_tokens integer`,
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
