import { taskOf, type Task } from "./tasks";

export const steps = [
  ["read", "Read"],
  ["question", "Question"],
  ["ideas", "Ideas"],
  ["plan", "Plan"],
  ["write", "Write"],
  ["check", "Check"],
] as const;

const task1Labels: Partial<Record<string, string>> = { read: "Phrases", ideas: "Details" };

/** The same six steps. Task 1 names two of them in its own way. */
export function stepsOf(task: Task) {
  return task === 2 ? steps : steps.map(([step, label]) => [step, task1Labels[step] ?? label] as const);
}

export type StepId = typeof steps[number][0];
export type StepIds = { topicId: string; questionId: string };

export function practiceHref(step: Exclude<StepId, "read">, questionId: string) {
  return `/practice/${questionId}/${step}`;
}

export const resultHref = (questionId: string) => `/practice/${questionId}/result`;

export function stepHref(step: StepId, ids: StepIds): string {
  // Task 1 has no topics: its first step belongs to the question.
  if (step === "read") return taskOf(ids.questionId) === 1 ? `/practice/${ids.questionId}/read` : `/topics/${ids.topicId}/read`;
  return practiceHref(step, ids.questionId);
}
