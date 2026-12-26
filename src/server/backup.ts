import "server-only";
import type { Db } from "./db";

type StudentRecord = { id: string; name: string; created_at: Date; removed_at: Date | null };
type ContentRecord = { kind: string; id: string; value: string | null; hidden: boolean; version: number; updated_at: Date };
type WorkRecord = { kind: string; key: string; version: number; value: string; updated_at: Date };

/** The copy of all work in pieces, one student each, then the teacher's edits. Codes and sessions stay out. */
async function* pieces(db: Db, now: Date) {
  const students = await db.query<StudentRecord>("select id, name, created_at, removed_at from students order by created_at, id");
  yield `{"format":1,"createdAt":${JSON.stringify(now)},"students":[`;
  for (const [index, student] of students.entries()) {
    // As text: the stored characters go into the file without being read and written again.
    const works = await db.query<WorkRecord>(
      "select kind, key, version, value::text as value, updated_at from works where student_id = $1 order by kind, key", [student.id]);
    const head = JSON.stringify({ id: student.id, name: student.name, createdAt: student.created_at, removedAt: student.removed_at });
    const list = works.map(work => {
      const meta = JSON.stringify({ kind: work.kind, key: work.key, version: work.version, updatedAt: work.updated_at });
      return `${meta.slice(0, -1)},"value":${work.value}}`;
    });
    yield `${index ? "," : ""}${head.slice(0, -1)},"works":[${list.join(",")}]}`;
  }
  const content = await db.query<ContentRecord>(
    "select kind, id, value::text as value, hidden, version, updated_at from content_items order by kind, id");
  const items = content.map(item => {
    const meta = JSON.stringify({ kind: item.kind, id: item.id, hidden: item.hidden, version: item.version, updatedAt: item.updated_at });
    return `${meta.slice(0, -1)},"value":${item.value}}`;
  });
  yield `],"content":[${items.join(",")}]}`;
}

/** A failure in the middle errors the stream: the download breaks off instead of ending well. */
export function backupStream(db: Db, now = new Date()) {
  const source = pieces(db, now);
  const encoder = new TextEncoder();
  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        const next = await source.next();
        if (next.done) controller.close();
        else controller.enqueue(encoder.encode(next.value));
      } catch (error) {
        // Only the code: a database error can quote the work itself.
        console.error("Backup failed.", (error as { code?: string }).code ?? "");
        controller.error(new Error("Backup failed."));
      }
    },
  });
}
