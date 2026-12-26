import { notFound } from "next/navigation";
import { IdeasScreen } from "@/components/IdeasScreen/IdeasScreen";
import { getIdeaPrompts, getTopics } from "@/lib/content";

export default async function IdeasPage({ params }: { params: Promise<{ questionId: string }> }) {
  const { questionId } = await params;
  for (const topic of getTopics()) {
    const question = topic.questions.find(item => item.id === questionId);
    if (question) {
      return <IdeasScreen key={questionId} topic={topic.name} ids={{ topicId: topic.id, questionId }}
        question={question} groups={getIdeaPrompts()} />;
    }
  }
  notFound();
}
