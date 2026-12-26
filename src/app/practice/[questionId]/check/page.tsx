import { taskPrompt } from "@/lib/taskText";
import { notFound } from "next/navigation";
import { CheckScreen } from "@/components/CheckScreen/CheckScreen";
import { getIdeaPrompts, getStructures, getTask } from "@/lib/content";
import { loadContent } from "@/server/content";
import { requireStudent } from "@/server/auth/request";
import { studentKey } from "@/server/review/ai";

export default async function CheckPage({ params }: { params: Promise<{ questionId: string }> }) {
  await requireStudent();
  const { questionId } = await params;
  const task = getTask(questionId);
  if (task) {
    // Task 1 has no AI check yet.
    return <CheckScreen key={questionId} topic={task.name} ids={{ topicId: questionId, questionId }}
      question={taskPrompt(task)} type="opinion" collocations={[]} structures={getStructures()}
      promptGroups={getIdeaPrompts()} ai={false} />;
  }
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
