import { redirect } from "next/navigation";
import { TopicList } from "@/components/TopicList/TopicList";
import { Welcome } from "@/components/Welcome/Welcome";
import { getStudent, isTeacher } from "@/server/auth/request";
import { loadContent } from "@/server/content";

export default async function Home() {
  const student = await getStudent();
  if (!student) {
    if (await isTeacher()) redirect("/teacher");
    return <Welcome />;
  }
  const content = await loadContent();
  const topics = content.topics.map(({ id, category, name, questions }) => ({
    id, category, name, questions: questions.map(({ id }) => ({ id })),
  }));
  const tasks = content.tasks.map(({ id, name, kind }) => ({ id, name, kind }));
  return <TopicList topics={topics} tasks={tasks} student={{ id: student.id, name: student.name }} />;
}
