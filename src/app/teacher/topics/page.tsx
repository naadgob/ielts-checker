import { TeacherTopics } from "@/components/TeacherTopics/TeacherTopics";
import { requireTeacher } from "@/server/auth/request";
import { getContent } from "@/server/content";
import { getDb } from "@/server/db";
import { privateMetadata } from "../../private-metadata";

export const metadata = privateMetadata;

export default async function TopicsPage() {
  await requireTeacher();
  const db = await getDb();
  const [all, visible] = await Promise.all([getContent(db, true), getContent(db)]);
  const topics = new Set(visible.topics.map(topic => topic.id));
  const articles = new Set(visible.articles.map(article => article.id));
  return <TeacherTopics
    topics={all.topics.map(({ id, name, category, questions }) =>
      ({ id, name, category, questions: questions.length, hidden: !topics.has(id) }))}
    articles={all.articles.map(({ id, title }) => ({ id, title, hidden: !articles.has(id) }))} />;
}
