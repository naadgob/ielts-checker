import { expect, test } from "vitest";
import { numberedIssues, splitEssay } from "./pieces";

const issue = (start: number, end: number) => ({ start, end, rule: "test", message: "Test." });

test("without issues, slices reconstruct each original paragraph including whitespace", () => {
  const source = "  First  \r\n\r\nSecond\r\n Third\r\nFourth \r\nFifth";
  const parts = splitEssay(source, [], [], 2);
  expect(parts.map(part => part.slot)).toEqual(["intro", "body-1", "body-2", "extra", "conclusion"]);
  expect(parts.map(part => part.pieces.map(piece => source.slice(piece.start, piece.end)).join("")))
    .toEqual(["  First  ", "Second", " Third", "Fourth ", "Fifth"]);
  expect(parts.every(part => part.pieces.every(piece => piece.issue === null && !piece.phrase))).toBe(true);
});

test("a phrase inside an issue retains both annotations", () => {
  const [part] = splitEssay("abcdefgh", [issue(1, 7)], [{ start: 3, end: 5 }], 2);
  expect(part?.pieces).toEqual([
    { start: 0, end: 1, issue: null, phrase: false },
    { start: 1, end: 3, issue: 1, phrase: false },
    { start: 3, end: 5, issue: 1, phrase: true },
    { start: 5, end: 7, issue: 1, phrase: false },
    { start: 7, end: 8, issue: null, phrase: false },
  ]);
});

test("a partially overlapping phrase has both annotations only at their intersection", () => {
  const [part] = splitEssay("abcdefgh", [issue(1, 4)], [{ start: 3, end: 6 }], 2);
  expect(part?.pieces.slice(1, 4)).toEqual([
    { start: 1, end: 3, issue: 1, phrase: false },
    { start: 3, end: 4, issue: 1, phrase: true },
    { start: 4, end: 6, issue: null, phrase: true },
  ]);
});

test("issue numbers follow text order and overlapping issues keep the earlier one", () => {
  expect(numberedIssues([issue(5, 7), issue(2, 4), issue(1, 3)])).toEqual([issue(1, 3), issue(5, 7)]);
  const [part] = splitEssay("abcdefgh", [issue(5, 7), issue(2, 4), issue(1, 3)], [], 2);
  expect(part?.pieces.filter(piece => piece.issue !== null).map(piece => piece.issue)).toEqual([1, 2]);
});
