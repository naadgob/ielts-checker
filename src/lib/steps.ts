export const steps = [
  ["read", "Read"],
  ["question", "Question"],
  ["ideas", "Ideas"],
  ["plan", "Plan"],
  ["write", "Write"],
  ["check", "Check"],
] as const;

export type StepId = typeof steps[number][0];
export type StepIds = { topicId: string; questionId: string };

export function practiceHref(step: Exclude<StepId, "read">, questionId: string) {
  return `/practice/${questionId}/${step}`;
}

export function stepHref(step: StepId, ids: StepIds): string {
  if (step === "read") return `/topics/${ids.topicId}/read`;
  return practiceHref(step, ids.questionId);
}
