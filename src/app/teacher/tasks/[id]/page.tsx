import { notFound } from "next/navigation";
import { TaskEditor } from "@/components/ContentEditor/TaskEditor";
import { blankTask, taskToForm } from "@/lib/content/form";
import { getTask } from "@/lib/content";
import { requireTeacher } from "@/server/auth/request";
import { editorEntry } from "@/server/content";
import { getDb } from "@/server/db";
import { questionUse } from "@/server/teacher-works";
import { privateMetadata } from "../../../private-metadata";

export const metadata = privateMetadata;

export default async function TaskPage({ params }: { params: Promise<{ id: string }> }) {
  await requireTeacher();
  const { id } = await params;
  const db = await getDb();
  const entry = id === "new" ? undefined : await editorEntry(db, "task", id);
  if (entry === null) notFound();
  // What students see while the task has no picture of the teacher's: the same choice as in saveTask.
  const drawn = entry && !entry.value.visuals.some(visual => visual.type === "picture") ? entry.value : getTask(id);
  return <TaskEditor key={id}
    entry={entry && { id, version: entry.version, hidden: entry.hidden, changed: entry.changed, fromFile: entry.fromFile }}
    initial={entry ? taskToForm(entry.value) : blankTask()} drawing={drawn}
    students={entry ? (await questionUse(db))[id] ?? 0 : 0} />;
}
