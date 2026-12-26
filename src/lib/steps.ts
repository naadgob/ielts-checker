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

export function practiceHref(step: "question" | "ideas" | "plan" | "write", questionId: string) {
  return `/practice/${questionId}/${step}`;
}

export function stepHref(step: StepId, ids: StepIds): string | null {
  if (step === "read") return `/topics/${ids.topicId}/read`;
  return step === "write" || step === "question" || step === "ideas" || step === "plan" ? practiceHref(step, ids.questionId) : null;
}
