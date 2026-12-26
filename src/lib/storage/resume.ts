import { practiceHref } from "@/lib/steps";
import { countWords } from "@/lib/essay/words";
import type { Draft } from "@/types/draft";

export type ResumeTopic = { name: string; questions: readonly { id: string }[] };

export function getResume(drafts: readonly Draft[], topics: readonly ResumeTopic[]) {
  const names = new Map(topics.flatMap(topic =>
    topic.questions.map(({ id }) => [id, topic.name] as const),
  ));
  let latest: Draft | undefined;

  for (const draft of drafts) {
    if (names.has(draft.questionId) &&
        (!latest || Date.parse(draft.updatedAt) > Date.parse(latest.updatedAt))) {
      latest = draft;
    }
  }

  return latest ? {
    topicName: names.get(latest.questionId)!,
    words: countWords(latest.essay),
    questionId: latest.questionId,
  } : null;
}

export function getResumeHref({ words, questionId }: { words: number; questionId: string }) {
  return practiceHref(words ? "write" : "question", questionId);
}
