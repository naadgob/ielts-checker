import "server-only";
import { createHash } from "node:crypto";
import type { Db } from "./db";

type StudentRecord = { id: string; name: string; created_at: string; removed_at: string | null };
type ContentRecord = { kind: string; id: string; value: string | null; hidden: boolean; version: number; updated_at: string };
type SubmissionRecord = {
  id: string; question_id: string; topic: string; question: string; essay: string;
  submitted_at: string; reviewed_at: string | null;
};
type WorkRecord = { kind: string; key: string; version: number; value: string; updated_at: string };

/** As text: a JS Date would cut the microseconds off. */
const time = (column: string) =>
  `to_char(${column} at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') as ${column.split(".")[1]}`;

/** The copy of all work in pieces, one student each, then the teacher's edits and pictures. Codes and sessions stay out. */
async function readPieces(db: Db, now: Date) {
  const students = await db.query<StudentRecord>(
    `select s.id, s.name, ${time("s.created_at")}, ${time("s.removed_at")} from students s order by s.created_at, s.id`);
  const pieces = [`{"format":1,"createdAt":${JSON.stringify(now)},"students":[`];
  for (const [index, student] of students.entries()) {
    // As text: the stored characters go into the file without being read and written again.
    const works = await db.query<WorkRecord>(
      `select w.kind, w.key, w.version, w.value::text as value, ${time("w.updated_at")} from works w
       where w.student_id = $1 order by w.kind, w.key`, [student.id]);
    const head = JSON.stringify({ id: student.id, name: student.name, createdAt: student.created_at, removedAt: student.removed_at });
    const list = works.map(work => {
      const meta = JSON.stringify({ kind: work.kind, key: work.key, version: work.version, updatedAt: work.updated_at });
      return `${meta.slice(0, -1)},"value":${work.value}}`;
    });
    const submissions = await db.query<SubmissionRecord>(
      `select s.id, s.question_id, s.topic, s.question, s.essay, ${time("s.submitted_at")}, ${time("s.reviewed_at")}
       from submissions s where s.student_id = $1 order by s.submitted_at, s.id`, [student.id]);
    const saved = submissions.map(row => ({ id: row.id, questionId: row.question_id, topic: row.topic, question: row.question,
      essay: row.essay, submittedAt: row.submitted_at, reviewedAt: row.reviewed_at }));
    pieces.push(`${index ? "," : ""}${head.slice(0, -1)},"works":[${list.join(",")}],"submissions":${JSON.stringify(saved)}}`);
  }
  const content = await db.query<ContentRecord>(
    `select c.kind, c.id, c.value::text as value, c.hidden, c.version, ${time("c.updated_at")} from content_items c order by c.kind, c.id`);
  const items = content.map(item => {
    const meta = JSON.stringify({ kind: item.kind, id: item.id, hidden: item.hidden, version: item.version, updatedAt: item.updated_at });
    return `${meta.slice(0, -1)},"value":${item.value}}`;
  });
  pieces.push(`],"content":[${items.join(",")}],"pictures":[`);
  const pictures = await db.query<{ id: string }>("select id from pictures order by created_at, id");
  // One picture each piece, read one by one.
  for (const [index, { id }] of pictures.entries()) {
    const [row] = await db.query<{ type: string; bytes: Uint8Array; created_at: string }>(
      `select p.type, p.bytes, ${time("p.created_at")} from pictures p where p.id = $1`, [id]);
    pieces.push((index ? "," : "") + JSON.stringify(
      { id, type: row!.type, createdAt: row!.created_at, data: Buffer.from(row!.bytes).toString("base64"),
        sha256: createHash("sha256").update(row!.bytes).digest("hex") }));
  }
  pieces.push("]}");
  return pieces;
}

/**
 * Everything is read first, as it was at one moment, and the transaction is over before the download starts:
 * a slow or cancelled download holds nothing. A failure errors the stream instead of ending it well.
 */
export function backupStream(db: Db, now = new Date()) {
  const encoder = new TextEncoder();
  let pieces: string[] | undefined;
  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        pieces ??= await db.transaction(async tx => {
          await tx.query("set transaction isolation level repeatable read, read only");
          return readPieces(tx, now);
        });
        const next = pieces.shift();
        if (next === undefined) controller.close();
        else controller.enqueue(encoder.encode(next));
      } catch (error) {
        // Only the code: a database error can quote the work itself.
        console.error("Backup failed.", (error as { code?: string }).code ?? "");
        controller.error(new Error("Backup failed."));
      }
    },
  });
}
