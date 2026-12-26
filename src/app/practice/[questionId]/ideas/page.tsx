import { notFound } from "next/navigation";
import { IdeasScreen } from "@/components/IdeasScreen/IdeasScreen";
import { getIdeaPrompts } from "@/lib/content";
import { loadContent } from "@/server/content";
import { requireStudent } from "@/server/auth/request";

export default async function IdeasPage({ params }: { params: Promise<{ questionId: string }> }) {
  await requireStudent();
  const { questionId } = await params;
  const { topics } = await loadContent();
  for (const topic of topics) {
    const question = topic.questions.find(item => item.id === questionId);
    if (question) {
      return <IdeasScreen key={questionId} topic={topic.name} ids={{ topicId: topic.id, questionId }}
        question={question} groups={getIdeaPrompts()} />;
    }
  }
  notFound();
}
