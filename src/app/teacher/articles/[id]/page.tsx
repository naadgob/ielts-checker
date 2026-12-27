import { notFound } from "next/navigation";
import { ArticleEditor } from "@/components/ContentEditor/ArticleEditor";
import { articleToForm, blankArticle } from "@/lib/content/form";
import { requireTeacher } from "@/server/auth/request";
import { editorEntry } from "@/server/content";
import { getDb } from "@/server/db";
import { privateMetadata } from "../../../private-metadata";

export const metadata = privateMetadata;

export default async function ArticlePage({ params }: { params: Promise<{ id: string }> }) {
  await requireTeacher();
  const { id } = await params;
  const entry = id === "new" ? undefined : await editorEntry(await getDb(), "article", id);
  if (entry === null) notFound();
  return <ArticleEditor key={id}
    entry={entry && { id, version: entry.version, hidden: entry.hidden, changed: entry.changed, fromFile: entry.fromFile }}
    initial={entry ? articleToForm(entry.value) : blankArticle()} />;
}
