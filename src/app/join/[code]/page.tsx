import { Join } from "@/components/Join/Join";
import { getStudent } from "@/server/auth/request";
import { getDb } from "@/server/db";
import { findStudentByCode } from "@/server/students";
import { privateMetadata } from "../../private-metadata";

export const metadata = privateMetadata;

/** Only shows the button: messengers open links for previews, so opening changes nothing. */
export default async function JoinPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const current = await getStudent();
  const student = await findStudentByCode(await getDb(), code);
  return <Join student={student && { name: student.name, code: student.code }}
    signedInAs={student && current && current.id !== student.id ? current.name : null} />;
}
