import { Students } from "@/components/Students/Students";
import { formatCode } from "@/server/auth/codes";
import { requireTeacher } from "@/server/auth/request";
import { getDb } from "@/server/db";
import { orderStudents } from "@/server/student-profile";
import { listStudents } from "@/server/students";
import { workSummaries } from "@/server/teacher-works";
import { privateMetadata } from "../private-metadata";

export const metadata = privateMetadata;

export default async function TeacherPage() {
  await requireTeacher();
  const db = await getDb();
  const [all, summaries] = await Promise.all([listStudents(db), workSummaries(db)]);
  const none = { essays: 0, last: null };
  const now = Date.now();
  const active = all.filter(student => !student.removedAt)
    .map(({ id, name, code }) => ({ id, name, code: formatCode(code), work: summaries.get(id) ?? none }));
  return <Students
    students={orderStudents(active, now)}
    former={all.filter(student => student.removedAt).map(({ id, name }) => ({ id, name, days: null, work: summaries.get(id) ?? none }))} />;
}
