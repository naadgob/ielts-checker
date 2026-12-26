import { expect, test } from "vitest";
import { stepHref, steps } from "./steps";

test("each step has a URL", () => {
  const ids = { topicId: "crime", questionId: "crime-2" };
  expect(steps.map(([step]) => stepHref(step, ids))).toEqual([
    "/topics/crime/read", "/practice/crime-2/question", "/practice/crime-2/ideas", "/practice/crime-2/plan", "/practice/crime-2/write", "/practice/crime-2/check",
  ]);
});
