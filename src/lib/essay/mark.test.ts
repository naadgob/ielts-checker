import { describe, expect, it } from "vitest";
import { markPhrase } from "./mark";

const hits = (example: string, phrase: string) => markPhrase(example, phrase).filter(piece => piece.hit).map(piece => piece.text);

describe("markPhrase", () => {
  it("marks the phrase without regard to case and keeps the whole text", () => {
    const pieces = markPhrase("Overall, the car was the most popular.", "overall,");
    expect(pieces[0]).toEqual({ text: "Overall,", hit: true });
    expect(pieces.map(piece => piece.text).join("")).toBe("Overall, the car was the most popular.");
  });

  it("marks each part around an ellipsis, in order", () => {
    expect(hits("The number rose from 20,000 to 70,000.", "rose from … to …")).toEqual(["rose from", "to"]);
    expect(hits("It went to 5 after it rose from 1.", "rose from … to …")).toEqual([]);
  });

  it("does not mark inside a longer word", () => {
    expect(hits("The stock fell to 5 in total.", "to")).toEqual(["to"]);
    expect(hits("Stores closed.", "to")).toEqual([]);
  });

  it("marks nothing when the phrase is not there", () => {
    expect(markPhrase("Sales grew.", "increased by")).toEqual([{ text: "Sales grew.", hit: false }]);
    expect(markPhrase("Sales grew.", "…")).toEqual([{ text: "Sales grew.", hit: false }]);
  });
});
