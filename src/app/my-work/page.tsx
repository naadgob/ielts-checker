import { redirect } from "next/navigation";
import { MyWork } from "@/components/MyWork/MyWork";
import { getTasks } from "@/lib/content";
import { taskPrompt } from "@/lib/taskText";
import { requireStudent } from "@/server/auth/request";
import { loadContent } from "@/server/content";
import { getDb } from "@/server/db";
import { myWork } from "@/server/student-profile";
import { studentSubmissions } from "@/server/submissions";
import { privateMetadata } from "../private-metadata";

export const metadata = privateMetadata;

export default async function MyWorkPage() {
  // The only source of the id: nothing is taken from the address.
  const student = await requireStudent();
  const db = await getDb();
  const [content, submissions, work] = await Promise.all([
    loadContent(), studentSubmissions(db, student.id), myWork(db, student.id),
  ]);
  if (!work) redirect("/");
  const questions = [
    ...content.topics.flatMap(topic => topic.questions.map(question => ({
      questionId: question.id, topic: topic.name, prompt: question.prompt,
    }))),
    ...getTasks().map(task => ({ questionId: task.id, topic: task.name, prompt: taskPrompt(task) })),
  ];
  return <MyWork student={{ id: student.id, name: student.name }} questions={questions} submissions={submissions} work={work} />;
}
