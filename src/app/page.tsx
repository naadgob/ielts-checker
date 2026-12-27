import { redirect } from "next/navigation";
import { TopicList } from "@/components/TopicList/TopicList";
import { Welcome } from "@/components/Welcome/Welcome";
import { getStudent, isTeacher } from "@/server/auth/request";
import { loadContent } from "@/server/content";
import { getDb } from "@/server/db";
import { submittedQuestions } from "@/server/submissions";

export default async function Home() {
  const student = await getStudent();
  if (!student) {
    if (await isTeacher()) redirect("/teacher");
    return <Welcome />;
  }
  const [content, submitted] = await Promise.all([loadContent(), getDb().then(db => submittedQuestions(db, student.id))]);
  const topics = content.topics.map(({ id, category, name, questions }) => ({
    id, category, name, questions: questions.map(({ id }) => ({ id })),
  }));
  const tasks = content.tasks.map(({ id, name, kind }) => ({ id, name, kind }));
  return <TopicList topics={topics} tasks={tasks} submitted={submitted} student={{ id: student.id, name: student.name }} />;
}
