import { ideasText, taskPrompt } from "@/lib/taskText";
import { notFound } from "next/navigation";
import { CheckScreen } from "@/components/CheckScreen/CheckScreen";
import { getDetailPrompts, getIdeaPrompts, getStructures, getTaskPhrases } from "@/lib/content";
import { loadContent, loadTask } from "@/server/content";
import { requireStudent } from "@/server/auth/request";
import { studentKey } from "@/server/review/ai";
import { getDb } from "@/server/db";
import { latestSubmission, submissionPromptVersion } from "@/server/submissions";
import { privateMetadata } from "../../../private-metadata";

export const metadata = privateMetadata;

export default async function CheckPage({ params }: { params: Promise<{ questionId: string }> }) {
  const student = await requireStudent();
  const { questionId } = await params;
  const getSubmission = async () => latestSubmission(await getDb(), student.id, questionId);
  const task = await loadTask(questionId);
  if (task) {
    const { title, intro } = ideasText(task.kind);
    return <CheckScreen key={questionId} topic={task.name} ids={{ topicId: questionId, questionId }} chart={task}
      question={taskPrompt(task)} submission={await getSubmission()} promptVersion={submissionPromptVersion(taskPrompt(task))} structures={getStructures()}
      collocations={getTaskPhrases(task.kind).flatMap(group => group.phrases.map(item => item.phrase))}
      promptGroups={[{ id: "personal", title, intro, prompts: getDetailPrompts(task.kind) }]} ai={studentKey() !== null} />;
  }
  const { topics } = await loadContent();
  for (const topic of topics) {
    const question = topic.questions.find(item => item.id === questionId);
    if (question) {
      return <CheckScreen key={questionId} topic={topic.name} ids={{ topicId: topic.id, questionId }}
        question={question.prompt} submission={await getSubmission()} promptVersion={submissionPromptVersion(question.prompt)} type={question.type} collocations={topic.collocations.map(item => item.phrase)}
        structures={getStructures()} promptGroups={getIdeaPrompts()} ai={studentKey() !== null} />;
    }
  }
  notFound();
}
