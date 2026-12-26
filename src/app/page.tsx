import { TopicList } from "@/components/TopicList/TopicList";
import { getTopics } from "@/lib/content";

export default function Home() {
  const topics = getTopics().map(({ id, category, name, questions }) => ({
    id, category, name, questions: questions.map(({ id }) => ({ id })),
  }));
  return <TopicList topics={topics} />;
}
