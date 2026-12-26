import type { Draft } from "@/types/draft";

export const planSlots = ["intro", "body-1", "body-2", "conclusion"] as const;
export const planLabels = { intro: "Introduction", "body-1": "Body 1", "body-2": "Body 2", conclusion: "Conclusion" };

function paragraphs(plan: Draft["plan"]) {
  return [
    [plan.introduction.paraphrase, plan.introduction.position],
    ...plan.body.map(body => [body.topicSentence, body.explanation, body.example, body.link]),
    [plan.conclusion.summary, plan.conclusion.answer],
  ];
}

export function planProgress(plan: Draft["plan"]) {
  return paragraphs(plan).map(fields => fields.filter(field => field.trim()).length / fields.length);
}

export function planText(plan: Draft["plan"]) {
  const missing: (typeof planSlots[number])[] = [];
  const blocks = paragraphs(plan).map((fields, index) => {
    const block = fields.map(field => field.trim().replace(/\s*[\r\n]+\s*/g, " ")).filter(Boolean).join(" ");
    if (!block) missing.push(planSlots[index]!);
    return block;
  });
  return { text: blocks.filter(Boolean).join("\n"), missing };
}

export function hasPlan(plan: Draft["plan"]) {
  return planProgress(plan).some(Boolean) || plan.body.some(body => body.about.trim() || body.role !== null);
}
