import { notFound } from "next/navigation";
import { ResultScreen } from "@/components/ResultScreen/ResultScreen";
import { getTopics } from "@/lib/content";
import { requireStudent } from "@/server/auth/request";

export default async function ResultPage({ params }: { params: Promise<{ questionId: string }> }) {
  await requireStudent();
  const { questionId } = await params;
  const topic = getTopics().find(item => item.questions.some(question => question.id === questionId));
  if (!topic) notFound();

  return <ResultScreen key={questionId} topic={topic.name} ids={{ topicId: topic.id, questionId }} />;
}
