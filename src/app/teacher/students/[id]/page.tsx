import { notFound } from "next/navigation";
import { StudentWorks } from "@/components/TeacherWorks/StudentWorks";
import { getTasks } from "@/lib/content";
import { taskPrompt } from "@/lib/taskText";
import { requireTeacher } from "@/server/auth/request";
import { loadContent } from "@/server/content";
import { getDb } from "@/server/db";
import { studentWorks } from "@/server/teacher-works";
import { privateMetadata } from "../../../private-metadata";

export const metadata = privateMetadata;

export default async function StudentPage({ params }: { params: Promise<{ id: string }> }) {
  await requireTeacher();
  const { id } = await params;
  const result = await studentWorks(await getDb(), id);
  if (!result) notFound();
  const questions = new Map([
    ...(await loadContent(true)).topics.flatMap(topic =>
      topic.questions.map(question => [question.id, { topic: topic.name, prompt: question.prompt }] as const)),
    ...getTasks().map(task => [task.id, { topic: "Task 1: " + task.name, prompt: taskPrompt(task) }] as const),
  ]);
  return <StudentWorks id={result.student.id} name={result.student.name}
    works={result.works.map(work => ({ ...work, question: questions.get(work.questionId) }))} />;
}
