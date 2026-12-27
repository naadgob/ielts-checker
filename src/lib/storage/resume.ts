import { hasPlan } from "@/lib/plan/text";
import { practiceHref } from "@/lib/steps";
import { countWords } from "@/lib/essay/words";
import type { Draft } from "@/types/draft";

export type ResumeTopic = { name: string; questions: readonly { id: string }[] };

export function getDraftResume(draft: Draft) {
  const words = countWords(draft.essay);
  const step = words ? "write" : hasPlan(draft.plan) ? "plan"
    : Object.values(draft.ideaNotes).some(note => note.trim()) ? "ideas" : "question";
  return { words, step } as const;
}

/** `submitted`: questions with a submitted essay. An empty essay there is a new attempt: its plan is ready, so it goes to Write. */
export function getResume(drafts: readonly Draft[], topics: readonly ResumeTopic[], submitted?: ReadonlySet<string>) {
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
  const { words, step } = getDraftResume(latest);
  return {
    topicName: names.get(latest.questionId)!,
    words,
    step: submitted?.has(latest.questionId) ? "write" : step,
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
