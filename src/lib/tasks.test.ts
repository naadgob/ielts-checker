import { expect, it } from "vitest";
import { firstEmpty, taskState } from "./tasks";

it("opens the first empty task, or none when all are filled", () => {
  expect(firstEmpty(["", "", ""])).toBe(0);
  expect(firstEmpty(["Crime", "  ", ""])).toBe(1);
  expect(firstEmpty(["a", "b", "c"])).toBe(-1);
});

it("marks a task as done, now or next", () => {
  expect(taskState(true, true)).toBe("now");
  expect(taskState(false, true)).toBe("done");
  expect(taskState(false, false)).toBe("next");
});
