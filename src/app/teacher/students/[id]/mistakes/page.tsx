import { notFound } from "next/navigation";
import { StudentProfile } from "@/components/StudentProfile/StudentProfile";
import { requireTeacher } from "@/server/auth/request";
import { getDb } from "@/server/db";
import { studentProfile } from "@/server/student-profile";
import { privateMetadata } from "../../../../private-metadata";

export const metadata = privateMetadata;

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  await requireTeacher();
  const { id } = await params;
  const profile = await studentProfile(await getDb(), id);
  if (!profile) notFound();
  return <StudentProfile profile={profile} tab="mistakes" />;
}
