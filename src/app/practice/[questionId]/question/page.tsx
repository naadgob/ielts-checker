import { notFound } from "next/navigation";
import { QuestionScreen } from "@/components/QuestionScreen/QuestionScreen";
import { getTopics } from "@/lib/content";
import { requireStudent } from "@/server/auth/request";

export default async function QuestionPage({ params }: { params: Promise<{ questionId: string }> }) {
  await requireStudent();
  const { questionId } = await params;
  for (const topic of getTopics()) {
    const question = topic.questions.find(item => item.id === questionId);
    if (question) {
      return <QuestionScreen key={questionId} topic={topic.name} ids={{ topicId: topic.id, questionId }}
        question={question}
        number={topic.questions.indexOf(question) + 1} total={topic.questions.length} alternatives={topic.questions.filter(item => item.id !== questionId)
          .map(({ id, prompt }) => ({ id, prompt }))} />;
    }
  }
  notFound();
}
