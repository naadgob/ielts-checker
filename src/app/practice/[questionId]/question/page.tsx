import { getTask } from "@/lib/content";
import { taskPrompt } from "@/lib/taskText";
import { notFound } from "next/navigation";
import { QuestionScreen } from "@/components/QuestionScreen/QuestionScreen";
import { loadContent } from "@/server/content";
import { requireStudent } from "@/server/auth/request";

export default async function QuestionPage({ params }: { params: Promise<{ questionId: string }> }) {
  await requireStudent();
  const { questionId } = await params;
  const task = getTask(questionId);
  if (task) {
    return <QuestionScreen key={questionId} topic={task.name} ids={{ topicId: questionId, questionId }} chart={task}
      question={{ prompt: taskPrompt(task), example: task.example }} number={1} total={1} alternatives={[]} />;
  }
  const { topics } = await loadContent();
  for (const topic of topics) {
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
