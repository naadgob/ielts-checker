import { getTopics } from "@/lib/content";

/** Временная страница этапа 0: показывает, что контент подключён. Экраны – этап 1. */
export default function Home() {
  const topics = getTopics();
  const categories = [...new Set(topics.map((topic) => topic.category))];

  return (
    <>
      <header className="site-header">
        <div className="wrap">
          <h1>Idea to essay</h1>
          <p>IELTS Writing Task 2 practice</p>
          <a href="/practice/crime-1/write">Open the Write sample</a>
        </div>
      </header>
      <main className="wrap catalog">
        {categories.map((category) => (
          <section key={category}>
            <h2>{category}</h2>
            <ul>
              {topics
                .filter((topic) => topic.category === category)
                .map((topic) => (
                  <li key={topic.id}>
                    {topic.name} <span>{topic.questions.length} questions</span>
                  </li>
                ))}
            </ul>
          </section>
        ))}
      </main>
    </>
  );
}
