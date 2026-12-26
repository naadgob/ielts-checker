import { notFound } from "next/navigation";
import { PlanScreen } from "@/components/PlanScreen/PlanScreen";
import { getTopics } from "@/lib/content";

export default async function PlanPage({ params }: { params: Promise<{ questionId: string }> }) {
  const { questionId } = await params;
  for (const topic of getTopics()) {
    const question = topic.questions.find(item => item.id === questionId);
    if (question) {
      return <PlanScreen key={questionId} topic={topic.name} ids={{ topicId: topic.id, questionId }}
        question={question} model={topic.modelParagraph} />;
    }
  }
  notFound();
}
