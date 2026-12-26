import { expect, it } from "vitest";
import { getTask, getTasks } from "@/lib/content";
import { visualText } from "./visual-text";

const text = (id: string) => visualText(getTask("task1-" + id)!);

it("writes a line graph as a table", () => {
  const lines = text("getting-to-work").split("\n");
  expect(lines[0]).toMatch(/^Line graph: /);
  expect(lines[1]).toMatch(/^Unit: /);
  expect(lines[2]).toBe(" | Car | Bus | Bicycle");
  expect(lines[3]).toMatch(/^1990 \| 45 \| 38 \| 9$/);
});

it("writes both drawings of a mixed task, the bars and the pies", () => {
  const result = text("electricity");
  expect(result).toContain("Bar chart: Electricity produced in the region\nUnit: Terawatt-hours a year\n | Electricity\n2005 | 40");
  expect(result).toContain("Pie charts: Sources of electricity in 2005 and 2025 (%)\n | 2005 | 2025\nCoal | 58 | 24");
});

it("writes a table as it is printed", () => {
  expect(text("evening-courses")).toContain("Course | 2010 | 2015 | 2020 | 2025\nLanguages | 120 | 150 | 210 | 260");
});

it("numbers the steps of a process", () => {
  const result = text("glass-bottles");
  expect(result).toContain("1. Collecting: People put used bottles in special bins\n2. Transport: ");
  expect(result).toContain("It is a cycle");
});

it("says where each thing on a map is", () => {
  const result = text("village");
  expect(result).toContain("1995:\n- River: north, from west to east\n- Farmland: north-west\n- Trees: north-east\n- Main road: centre, from west to east\n- Houses: south-west");
  expect(result).toContain("2025:\n");
  expect(result).toContain("- Sports centre: south-east");
});

it("writes every task", () => {
  for (const task of getTasks()) expect(visualText(task), task.id).not.toMatch(/undefined|NaN|object Object/);
});
