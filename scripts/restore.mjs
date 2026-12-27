// Puts a copy from /teacher/backup into an empty database: node scripts/restore.mjs <file>
import { randomInt } from "node:crypto";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

// The same codes as src/server/auth/codes.ts makes.
const alphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const createCode = () => Array.from({ length: 12 }, () => alphabet[randomInt(alphabet.length)]).join("");

/** All or nothing. query(sql, params) must keep to one connection and resolve to { rows }. */
export async function restore(query, backup) {
  // Older copies have no content and no pictures.
  const content = backup?.content ?? [];
  const pictures = backup?.pictures ?? [];
  if (backup?.format !== 1 || !Array.isArray(backup.students) || !Array.isArray(content) || !Array.isArray(pictures)) {
    throw new Error("This is not a copy of the work.");
  }
  await query("begin");
  try {
    await query("lock table students in exclusive mode");
    if ((await query("select 1 from students limit 1")).rows.length) {
      throw new Error("The database already has students. Restore only into an empty one.");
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
    if (content.length) {
      await query("lock table content_items in exclusive mode");
      if ((await query("select 1 from content_items limit 1")).rows.length) {
        throw new Error("The database already has topic changes. Restore only into an empty one.");
      }
      for (const item of content) {
        await query("insert into content_items (kind, id, value, hidden, version, updated_at) values ($1, $2, $3::json, $4, $5, $6)",
          [item.kind, item.id, item.value === null ? null : JSON.stringify(item.value), item.hidden, item.version, item.updatedAt]);
      }
    }
    // A picture already there has this id and so these bytes.
    for (const picture of pictures) {
      await query("insert into pictures (id, type, bytes, created_at) values ($1, $2, $3, $4) on conflict (id) do nothing",
        [picture.id, picture.type, Buffer.from(picture.data, "base64"), picture.createdAt]);
    }
    await query("commit");
    return { students: backup.students.length, works };
  } catch (error) {
    await query("rollback");
    throw error;
  }
}

async function main(file) {
  const url = process.env.DATABASE_URL ?? "";
  if (!file || !/^postgres(ql)?:\/\//.test(url)) throw new Error("Use: DATABASE_URL=postgres://… node scripts/restore.mjs <file>");
  const backup = JSON.parse(await readFile(file, "utf8"));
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
  // Only the message: the details of a database error can quote the work itself.
  main(process.argv[2]).catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
