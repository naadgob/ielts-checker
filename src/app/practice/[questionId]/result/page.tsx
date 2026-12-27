import sample from "../../../../../content/task1/sample-review.json";
import { getTask } from "@/lib/content";
import { notFound } from "next/navigation";
import { ResultScreen } from "@/components/ResultScreen/ResultScreen";
import { loadContent, loadTask } from "@/server/content";
import { requireStudent } from "@/server/auth/request";

export default async function ResultPage({ params }: { params: Promise<{ questionId: string }> }) {
  await requireStudent();
  const { questionId } = await params;
  const task = await loadTask(questionId);
  if (task) return <ResultScreen key={questionId} topic={task.name} ids={{ topicId: questionId, questionId }}
    chart={task} sampleChart={getTask(sample.questionId)} />;
  const topic = (await loadContent()).topics.find(item => item.questions.some(question => question.id === questionId));
  if (!topic) notFound();

  return <ResultScreen key={questionId} topic={topic.name} ids={{ topicId: topic.id, questionId }} />;
}
