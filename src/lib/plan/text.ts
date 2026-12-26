import type { Task } from "@/lib/tasks";
import type { Draft } from "@/types/draft";
import { shapes, type PlanSlot } from "./shape";

/** The fields of each paragraph, in the order the paragraphs are written. */
function paragraphs(plan: Draft["plan"], task: Task) {
  const { slots, intro, body } = shapes[task];
  const fields: Record<PlanSlot, string[]> = {
    intro: intro.map(key => plan.introduction[key]),
    "body-1": body.map(key => plan.body[0][key]),
    "body-2": body.map(key => plan.body[1][key]),
    conclusion: [plan.conclusion.summary, plan.conclusion.answer],
  };
  return slots.map(slot => ({ slot, fields: fields[slot] }));
}

export function planProgress(plan: Draft["plan"], task: Task) {
  return paragraphs(plan, task).map(({ fields }) => fields.filter(field => field.trim()).length / fields.length);
}

export function planText(plan: Draft["plan"], task: Task) {
  const missing: PlanSlot[] = [];
  const blocks = paragraphs(plan, task).map(({ slot, fields }) => {
    const block = fields.map(field => field.trim().replace(/\s*[\r\n]+\s*/g, " ")).filter(Boolean).join(" ");
    if (!block) missing.push(slot);
    return block;
  });
  return { text: blocks.filter(Boolean).join("\n"), missing };
}

export function hasPlan(plan: Draft["plan"]) {
  // The Task 2 fields include every field of Task 1.
  return planProgress(plan, 2).some(Boolean) || plan.body.some(body => body.about.trim() || body.role !== null);
}
