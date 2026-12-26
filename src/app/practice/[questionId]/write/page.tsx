import { notFound } from "next/navigation";
import { getArticles, getTopics } from "@/lib/content";
import { getPhraseBook } from "@/lib/content/reading";
import { WriteScreen } from "@/components/WriteScreen/WriteScreen";

export default async function WritePage({ params }: { params: Promise<{ questionId: string }> }) {
  const { questionId } = await params;
  for (const topic of getTopics()) {
    const question = topic.questions.find(q => q.id === questionId);
    if (!question) continue;
    return <WriteScreen key={questionId} topic={topic.name} ids={{ topicId: topic.id, questionId }}
      phraseBook={[...getPhraseBook(topic, getArticles())]} sample={{
      question: question.prompt,
      position: question.example.position,
      ideas: [topic.ideas.first.points, topic.ideas.second.points],
      model: topic.modelParagraph,
    }} />;
  }
  notFound();
}
