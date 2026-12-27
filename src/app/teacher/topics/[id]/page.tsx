import { notFound } from "next/navigation";
import { TopicEditor } from "@/components/ContentEditor/TopicEditor";
import { blankTopic, topicToForm } from "@/lib/content/form";
import { requireTeacher } from "@/server/auth/request";
import { editorEntry, getContent } from "@/server/content";
import { getDb } from "@/server/db";
import { questionUse } from "@/server/teacher-works";
import { privateMetadata } from "../../../private-metadata";

export const metadata = privateMetadata;

/** "new" is never a topic's id: every new one ends in a random part. */
export default async function TopicPage({ params }: { params: Promise<{ id: string }> }) {
  await requireTeacher();
  const { id } = await params;
  const db = await getDb();
  const entry = id === "new" ? undefined : await editorEntry(db, "topic", id);
  if (entry === null) notFound();
  const [all, visible, use] = await Promise.all([getContent(db, true), getContent(db), questionUse(db)]);
  const shown = new Set(visible.articles.map(article => article.id));
  return <TopicEditor key={id}
    entry={entry && { id, version: entry.version, hidden: entry.hidden, changed: entry.changed, fromFile: entry.fromFile }}
    initial={entry ? topicToForm(entry.value) : blankTopic()}
    categories={[...new Set(all.topics.map(topic => topic.category))]}
    articles={all.articles.map(article => ({ id: article.id, title: article.title, hidden: !shown.has(article.id) }))}
    use={use} />;
}
