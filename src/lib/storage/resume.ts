import { hasPlan } from "@/lib/plan/text";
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

  if (!latest) return null;
  const words = countWords(latest.essay);
  const step = words ? "write" : hasPlan(latest.plan) ? "plan" : Object.values(latest.ideaNotes).some(note => note.trim()) ? "ideas" : "question";
  return {
    topicName: names.get(latest.questionId)!,
    words, step,
    questionId: latest.questionId,
  } as const;
}

export function getResumeHref({ step, questionId }: Pick<NonNullable<ReturnType<typeof getResume>>, "step" | "questionId">) {
  return practiceHref(step, questionId);
}

/** The category to open on the start page. None until the browser has been read. */
export function getOpenCategory(drafts: Draft[] | null, topics: (ResumeTopic & { category: string })[]) {
  if (!drafts) return null;
  const name = getResume(drafts, topics)?.topicName;
  return (topics.find(topic => topic.name === name) ?? topics[0])?.category ?? null;
}
