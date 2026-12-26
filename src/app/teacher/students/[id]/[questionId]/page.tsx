import { notFound } from "next/navigation";
import { StudentWork } from "@/components/TeacherWorks/StudentWork";
import { getIdeaPrompts } from "@/lib/content";
import { requireTeacher } from "@/server/auth/request";
import { loadContent } from "@/server/content";
import { getDb } from "@/server/db";
import { studentWork } from "@/server/teacher-works";
import { privateMetadata } from "../../../../private-metadata";

export const metadata = privateMetadata;

export default async function WorkPage({ params }: { params: Promise<{ id: string; questionId: string }> }) {
  await requireTeacher();
  const { id, questionId } = await params;
  const { topics } = await loadContent(true);
  const topic = topics.find(item => item.questions.some(question => question.id === questionId));
  const work = await studentWork(await getDb(), id, questionId, () => topic?.id);
  if (!work) notFound();
  return <StudentWork work={work} topic={topic?.name} prompt={topic?.questions.find(item => item.id === questionId)!.prompt}
    ideaPrompts={getIdeaPrompts().flatMap(group => group.prompts.map(({ id, label }) => ({ id, label })))} />;
}
