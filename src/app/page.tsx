import { redirect } from "next/navigation";
import { TopicList } from "@/components/TopicList/TopicList";
import { Welcome } from "@/components/Welcome/Welcome";
import { getTopics } from "@/lib/content";
import { getStudent, isTeacher } from "@/server/auth/request";

export default async function Home() {
  if (!await getStudent()) {
    if (await isTeacher()) redirect("/teacher");
    return <Welcome />;
  }
  const topics = getTopics().map(({ id, category, name, questions }) => ({
    id, category, name, questions: questions.map(({ id }) => ({ id })),
  }));
  return <TopicList topics={topics} />;
}
