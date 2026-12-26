import type { Task } from "@/lib/tasks";
import { criterionIds, type CriterionId, type Review } from "@/types/review";

export const criteriaInfo: Record<CriterionId, { name: string; description: string }> = {
  task: { name: "Task response", description: "Do you answer the whole question? Is your position clear?" },
  coherence: { name: "Coherence and cohesion", description: "Is your essay easy to follow, with one main idea in each paragraph?" },
  vocabulary: { name: "Lexical resource", description: "Do you use different words, and use them correctly?" },
  grammar: { name: "Grammatical range and accuracy", description: "Do you use different sentence types with few mistakes?" },
};

export const taskCriteria: Record<Task, typeof criteriaInfo> = {
  1: { ...criteriaInfo, task: { name: "Task achievement", description: "Do you describe the main features and use correct numbers?" } },
  2: criteriaInfo,
};

/** The lowest band; the first of equals. */
export function weakestCriterion(criteria: Review["criteria"]): CriterionId {
  return criterionIds.reduce<CriterionId>((weakest, id) => criteria[id].band < criteria[weakest].band ? id : weakest, criterionIds[0]);
}

export function formatBand(band: number): string {
  return band.toFixed(1);
}

export function shortenQuote(text: string): string {
  const characters = Array.from(text);
  if (characters.length <= 60) return text;
  const prefix = characters.slice(0, 59).join("");
  const words = /^\s/u.test(characters[59]!) ? prefix : prefix.replace(/\s+\S*$/u, "");
  return words.trimEnd() + "…";
}
