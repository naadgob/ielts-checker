import { redirect } from "next/navigation";
import { TopicList } from "@/components/TopicList/TopicList";
import { Welcome } from "@/components/Welcome/Welcome";
import { getStudent, isTeacher } from "@/server/auth/request";
import { loadContent } from "@/server/content";
import { getDb } from "@/server/db";
import { hasSubmissions } from "@/server/submissions";
import { getTasks } from "@/lib/content";

export default async function Home() {
  const student = await getStudent();
  if (!student) {
    if (await isTeacher()) redirect("/teacher");
    return <Welcome />;
  }
  const [content, submitted] = await Promise.all([loadContent(), hasSubmissions(await getDb(), student.id)]);
  const topics = content.topics.map(({ id, category, name, questions }) => ({
    id, category, name, questions: questions.map(({ id }) => ({ id })),
  }));
  const tasks = getTasks().map(({ id, name, kind }) => ({ id, name, kind }));
  return <TopicList topics={topics} tasks={tasks} submitted={submitted} student={{ id: student.id, name: student.name }} />;
}
