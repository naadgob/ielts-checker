import { expect, it } from "vitest";
import { criterionIds } from "@/types/review";
import { criteriaInfo, formatBand, shortenQuote, taskCriteria, weakestCriterion } from "./criteria";

it("shows a decimal place on overall bands", () => {
  expect(formatBand(6)).toBe("6.0");
  expect(formatBand(6.5)).toBe("6.5");
});

it("keeps short quotes and truncates longer quotes at a word boundary", () => {
  const exact = "abcde ".repeat(9) + "abcdef";
  expect(shortenQuote(exact)).toBe(exact);
  expect(shortenQuote(exact + "ghijk")).toBe("abcde ".repeat(9).trimEnd() + "…");
  expect(shortenQuote("a".repeat(61))).toBe("a".repeat(59) + "…");
});

it("has a name and learner explanation for all four criteria", () => {
  expect(Object.keys(criteriaInfo)).toEqual(criterionIds);
  for (const { name, description } of Object.values(criteriaInfo)) {
    expect(name).not.toBe("");
    expect(description).toMatch(/\?$/);
  }
});

it("opens the weakest criterion, the first of equals", () => {
  const criteria = (...bands: number[]) => Object.fromEntries(criterionIds.map((id, index) =>
    [id, { band: bands[index]!, good: null, improve: null }])) as Parameters<typeof weakestCriterion>[0];
  expect(weakestCriterion(criteria(7, 6, 5, 6))).toBe("vocabulary");
  expect(weakestCriterion(criteria(6, 5, 7, 5))).toBe("coherence");
  expect(weakestCriterion(criteria(6, 6, 6, 6))).toBe("task");
});

it("names the first criterion of Task 1 in its own way", () => {
  expect(taskCriteria[1].task).toEqual({ name: "Task achievement",
    description: "Do you describe the main features and use correct numbers?" });
  expect(Object.keys(taskCriteria[1])).toEqual(criterionIds);
  expect(taskCriteria[1].grammar).toEqual(criteriaInfo.grammar);
  expect(taskCriteria[2]).toBe(criteriaInfo);
});
