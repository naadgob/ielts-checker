import { taskPrompt, ideasText } from "@/lib/taskText";
import { notFound } from "next/navigation";
import { IdeasScreen } from "@/components/IdeasScreen/IdeasScreen";
import { getDetailPrompts, getIdeaPrompts } from "@/lib/content";
import { loadContent, loadTask } from "@/server/content";
import { requireStudent } from "@/server/auth/request";

export default async function IdeasPage({ params }: { params: Promise<{ questionId: string }> }) {
  await requireStudent();
  const { questionId } = await params;
  const task = await loadTask(questionId);
  if (task) {
    const { title, intro } = ideasText(task.kind);
    const groups = [{ id: "personal" as const, title, intro, prompts: getDetailPrompts(task.kind) }];
    return <IdeasScreen key={questionId} topic={task.name} ids={{ topicId: questionId, questionId }} chart={task}
      question={{ prompt: taskPrompt(task), type: "opinion" }} groups={groups} />;
  }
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
