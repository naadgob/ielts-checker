import { notFound } from "next/navigation";
import { CheckScreen } from "@/components/CheckScreen/CheckScreen";
import { getIdeaPrompts, getStructures } from "@/lib/content";
import { loadContent } from "@/server/content";
import { requireStudent } from "@/server/auth/request";
import { studentKey } from "@/server/review/ai";

export default async function CheckPage({ params }: { params: Promise<{ questionId: string }> }) {
  await requireStudent();
  const { questionId } = await params;
  const { topics } = await loadContent();
  for (const topic of topics) {
    const question = topic.questions.find(item => item.id === questionId);
    if (question) {
      return <CheckScreen key={questionId} topic={topic.name} ids={{ topicId: topic.id, questionId }}
        question={question.prompt} type={question.type} collocations={topic.collocations.map(item => item.phrase)}
        structures={getStructures()} promptGroups={getIdeaPrompts()} ai={studentKey() !== null} />;
    }
  }
  notFound();
}
