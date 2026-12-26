import { Students } from "@/components/Students/Students";
import { formatCode } from "@/server/auth/codes";
import { requireTeacher } from "@/server/auth/request";
import { getDb } from "@/server/db";
import { listStudents } from "@/server/students";
import { privateMetadata } from "../private-metadata";

export const metadata = privateMetadata;

export default async function TeacherPage() {
  await requireTeacher();
  const all = await listStudents(await getDb());
  return <Students
    students={all.filter(student => !student.removedAt).map(({ id, name, code }) => ({ id, name, code: formatCode(code) }))}
    former={all.filter(student => student.removedAt).map(({ id, name }) => ({ id, name }))} />;
}
