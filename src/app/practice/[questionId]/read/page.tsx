import { notFound } from "next/navigation";
import { PhrasesScreen } from "@/components/PhrasesScreen/PhrasesScreen";
import { getTask, getTaskPhrases } from "@/lib/content";
import { requireStudent } from "@/server/auth/request";

/** The first step of Task 1. In Task 2 it is Read, under the topic. */
export default async function PhrasesPage({ params }: { params: Promise<{ questionId: string }> }) {
  await requireStudent();
  const { questionId } = await params;
  const task = getTask(questionId);
  if (!task) notFound();
  return <PhrasesScreen key={questionId} task={task} groups={getTaskPhrases(task.kind)} />;
}
