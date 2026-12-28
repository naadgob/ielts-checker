// Puts a copy from /teacher/backup into an empty database: node scripts/restore.mjs <file>
import { createHash, randomInt } from "node:crypto";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { z } from "zod";

// Only fixed messages reach the terminal. Parser and driver errors can contain student data.
class CopyError extends Error {}

const timestamp = z.iso.datetime({ offset: true });
const version = z.int().positive();
const work = z.object({
  key: z.string().min(1), kind: z.string().min(1), version, updatedAt: timestamp,
  value: z.unknown().refine(value => value != null),
});
const submission = z.object({
  id: z.uuid(), questionId: z.string(), topic: z.string(), question: z.string(),
  essay: z.string(), submittedAt: timestamp, reviewedAt: timestamp.nullable(),
});
const copySchema = z.object({
  format: z.literal(1),
  students: z.array(z.object({
    id: z.uuid(), name: z.string(), createdAt: timestamp, removedAt: timestamp.nullable(),
    works: z.array(work), submissions: z.array(submission).optional(),
  })),
  content: z.array(z.object({
    // A hidden built-in topic can have version zero before its first edit.
    kind: z.string(), id: z.string(), version: z.int().nonnegative(), hidden: z.boolean(), updatedAt: timestamp,
    value: z.unknown().refine(value => value !== undefined),
  })).optional(),
  pictures: z.array(z.object({
    id: z.uuid(), type: z.enum(["image/png", "image/jpeg", "image/webp"]),
    data: z.base64().min(1), createdAt: timestamp, sha256: z.string().optional(),
  })).optional(),
});

function checkCopy(backup) {
  if (!copySchema.safeParse(backup).success) throw new CopyError("This is not a copy of the work or it is incomplete.");
  const pictures = new Set();
  for (const row of backup.pictures ?? []) {
    if (pictures.has(row.id)) throw new CopyError("Duplicate picture in the copy.");
    pictures.add(row.id);
    // Older downloads lack checksums. A checksum detects accidental corruption only.
    if (row.sha256 !== undefined && createHash("sha256").update(row.data, "base64").digest("hex") !== row.sha256) {
      throw new CopyError("A picture checksum does not match.");
    }
  }
  for (const item of backup.content ?? []) {
    const visuals = item.value?.visuals ?? [];
    if (!Array.isArray(visuals)) throw new CopyError("Invalid task visuals.");
    for (const visual of visuals) {
      if (visual?.type === "picture" && !pictures.has(visual.picture)) {
        throw new CopyError("A task picture is missing from the copy.");
      }
    }
  }
}

// The same codes as src/server/auth/codes.ts makes.
const alphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const createCode = () => Array.from({ length: 12 }, () => alphabet[randomInt(alphabet.length)]).join("");

/** All or nothing. query(sql, params) must keep to one connection and resolve to { rows }. */
export async function restore(query, backup) {
  checkCopy(backup);
  const content = backup?.content ?? [];
  const pictures = backup?.pictures ?? [];
  await query("begin");
  try {
    await query("lock table students, content_items, pictures in exclusive mode");
    if ((await query("select 1 from students limit 1")).rows.length) {
      throw new CopyError("The database already has students. Restore only into an empty one.");
    }
    if ((await query("select 1 from content_items limit 1")).rows.length) {
      throw new CopyError("The database already has topic changes. Restore only into an empty one.");
    }
    if ((await query("select 1 from pictures limit 1")).rows.length) {
      throw new CopyError("The database already has pictures. Restore only into an empty one.");
    }
    // Browsers that knew the old database will send their work again.
    await query("update database_id set id = gen_random_uuid()");
    let works = 0;
    for (const student of backup.students) {
      await query("insert into students (id, name, code, created_at, removed_at) values ($1, $2, $3, $4, $5)",
        [student.id, student.name, createCode(), student.createdAt, student.removedAt]);
      for (const work of student.works) {
        await query("insert into works (student_id, kind, key, version, value, updated_at) values ($1, $2, $3, $4, $5::json, $6)",
          [student.id, work.kind, work.key, work.version, JSON.stringify(work.value), work.updatedAt]);
        works++;
      }
      for (const submission of student.submissions ?? []) {
        await query(`insert into submissions (id, student_id, question_id, topic, question, essay, submitted_at, reviewed_at)
          values ($1, $2, $3, $4, $5, $6, $7, $8)`,
          [submission.id, student.id, submission.questionId, submission.topic, submission.question,
            submission.essay, submission.submittedAt, submission.reviewedAt]);
      }
    }
    for (const item of content) {
      await query("insert into content_items (kind, id, value, hidden, version, updated_at) values ($1, $2, $3::json, $4, $5, $6)",
        [item.kind, item.id, item.value === null ? null : JSON.stringify(item.value), item.hidden, item.version, item.updatedAt]);
    }
    for (const picture of pictures) {
      await query("insert into pictures (id, type, bytes, created_at) values ($1, $2, $3, $4)",
        [picture.id, picture.type, Buffer.from(picture.data, "base64"), picture.createdAt]);
    }
    await query("commit");
    return { students: backup.students.length, works };
  } catch (error) {
    await query("rollback");
    throw error;
  }
}

async function main(args) {
  const check = args[0] === "--check";
  const file = args[check ? 1 : 0];
  const url = process.env.DATABASE_URL ?? "";
  if (!file || args.length !== (check ? 2 : 1) || (!check && !/^postgres(ql)?:\/\//.test(url))) {
    throw new CopyError("Use: node scripts/restore.mjs [--check] <file>. Restore requires DATABASE_URL.");
  }
  let backup;
  try {
    backup = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(await readFile(file)));
  } catch {
    throw new CopyError("Cannot read the backup. Check the file and its JSON encoding.");
  }
  if (check) {
    checkCopy(backup);
    const total = key => backup.students.reduce((sum, row) => sum + (row[key]?.length ?? 0), 0);
    console.log(`Structure OK. Students: ${backup.students.length}, works: ${total("works")}, submissions: ${total("submissions")}, content: ${backup.content?.length ?? 0}, pictures: ${backup.pictures?.length ?? 0}.`);
    return;
  }
  const { default: pg } = await import("pg");
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  try {
    const done = await restore((sql, params) => client.query(sql, params), backup);
    console.log(`Restored students: ${done.students}, works: ${done.works}. Every student needs a new link.`);
  } finally {
    await client.end();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).catch(error => {
    console.error(error instanceof CopyError ? error.message : "Restore failed. Check the connection and target database before retrying.");
    process.exitCode = 1;
  });
}
