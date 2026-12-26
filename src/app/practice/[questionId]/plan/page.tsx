import { getTask } from "@/lib/content";
import { taskPrompt } from "@/lib/taskText";
import { notFound } from "next/navigation";
import { PlanScreen } from "@/components/PlanScreen/PlanScreen";
import { loadContent } from "@/server/content";
import { requireStudent } from "@/server/auth/request";

export default async function PlanPage({ params }: { params: Promise<{ questionId: string }> }) {
  await requireStudent();
  const { questionId } = await params;
  const task = getTask(questionId);
  if (task) {
    return <PlanScreen key={questionId} topic={task.name} ids={{ topicId: questionId, questionId }} chart={task}
      question={{ prompt: taskPrompt(task) }} model={undefined} />;
  }
  const { topics } = await loadContent();
  for (const topic of topics) {
    const question = topic.questions.find(item => item.id === questionId);
    if (question) {
      return <PlanScreen key={questionId} topic={topic.name} ids={{ topicId: topic.id, questionId }}
        question={question} model={topic.modelParagraph} />;
    }
  }
  notFound();
}
