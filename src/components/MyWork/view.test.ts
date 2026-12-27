import { expect, it } from "vitest";
import { myEssays } from "@/lib/storage/my-essays";
import { countMistakes } from "@/server/student-profile";
import { mistakeRows, orderedCriteria, tabOf, workSummary } from "./view";

it("opens Essays for an unknown tab, and for Scores without scores", () => {
  expect([tabOf(null, true), tabOf("nothing", true), tabOf("scores", false)]).toEqual(["essays", "essays", "essays"]);
  expect([tabOf("mistakes", false), tabOf("scores", true)]).toEqual(["mistakes", "scores"]);
});

it("works on a mistake rule first, then on repeats, then on Task 1", () => {
  const work = (questionId: string) => ({ questionId, title: questionId, date: "2026-12-27T12:00:00Z" });
  const question = { title: "Chart", label: "", prompt: "Chart", kind: "bar" as const };
  const essay = (id: string, text: string) => ({ work: work(id), essay: text, question });
  const all = mistakeRows(countMistakes([
    essay("task1-a", "He go. Society society society. In my opinion it is nice."),
    essay("task1-b", "Society society society."),
  ]));
  expect(all.map(row => row.key.split("-")[0])).toEqual(["rule", "repeat", "task", "task", "task"]);
  expect(all[1]?.title).toBe("Repeats “society”");
});

it("counts started, submitted and reviewed questions and leaves out zeros", () => {
  const at = "2026-12-27T12:00:00Z";
  const sent = (questionId: string, reviewedAt: string | null) =>
    ({ id: questionId, questionId, topic: "Crime", question: "?", essay: "Text.", submittedAt: at, reviewedAt });
  const rows = (list: ReturnType<typeof sent>[]) => workSummary(myEssays([], list, []));
  expect(rows([sent("a", at), sent("b", null)])).toBe("2 started · 2 submitted · 1 reviewed by your teacher");
  expect(rows([sent("b", null)])).toBe("1 started · 1 submitted");
});

it("puts the lowest criterion first and marks none when all are equal", () => {
  const make = (...bands: number[]) => bands.map((band, id) => ({ id, band }));
  expect(orderedCriteria(make(6.5, 6, 6, 5.5)).map(item => [item.id, item.lowest]))
    .toEqual([[3, true], [1, false], [2, false], [0, false]]);
  expect(orderedCriteria(make(6, 6)).map(item => [item.id, item.lowest])).toEqual([[0, false], [1, false]]);
});
