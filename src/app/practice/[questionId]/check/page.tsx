import { notFound } from "next/navigation";
import { CheckScreen } from "@/components/CheckScreen/CheckScreen";
import { getIdeaPrompts, getStructures, getTopics } from "@/lib/content";

export default async function CheckPage({ params }: { params: Promise<{ questionId: string }> }) {
  const { questionId } = await params;
  for (const topic of getTopics()) {
    const question = topic.questions.find(item => item.id === questionId);
    if (question) {
      return <CheckScreen key={questionId} topic={topic.name} ids={{ topicId: topic.id, questionId }}
        question={question.prompt} collocations={topic.collocations.map(item => item.phrase)}
        structures={getStructures()} promptGroups={getIdeaPrompts()} />;
    }
  }
  notFound();
}
