import { describe, expect, it } from "vitest";
import { task1Checks } from "./task1";

const found = (essay: string, id: string, kind: "line" | "map" | "process" = "line") =>
  task1Checks(essay, kind).find(check => check.id === id)!;
const words = (essay: string, id: string) => {
  const { range } = found(essay, id);
  return range && essay.slice(range.start, range.end);
};

describe("Task 1 hints", () => {
  it.each(["Overall, cars won.", "Cars, overall, won.", "In general cars won.", "It is clear that cars won.",
    "The most noticeable change is in cars."])("finds an overview in %j", line => {
    expect(found("Intro.\n" + line, "overview").ok).toBe(true);
    expect(found("Intro.\nDetails.\n\n" + line, "overview").ok).toBe(true);
  });

  it("does not count the first paragraph or a part of a word", () => {
    for (const essay of ["Overall, cars won.", "Overall, cars won.\nDetails.", "Intro.\nOveralls sold well.", ""])
      expect(found(essay, "overview")).toMatchObject({ ok: false, range: null });
    expect(words("Overall intro.\nBut overall it rose.", "overview")).toBe("overall");
  });

  it("finds numbers, but a year is not one", () => {
    expect(found("From 1990 to 2020, in the 1990s.", "numbers").ok).toBe(false);
    expect(words("In 2010 it was 45% of all.", "numbers")).toBe("45");
    expect(words("About 2,000 people.", "numbers")).toBe("2,000");
  });

  it.each(["I think", "In my opinion", "I believe", "In my view", "people should"])("shows the opinion %j", phrase => {
    for (const essay of [phrase + " cars are bad.", "Cars rose.\nHowever, " + phrase + " so."]) {
      expect(found(essay, "opinion").ok).toBe(false);
      expect(words(essay, "opinion")).toBe(phrase);
    }
  });

  it("finds no opinion in a plain description", () => {
    expect(found("The figure for bikes rose. Mi think.", "opinion")).toMatchObject({ ok: true, range: null });
  });

  it("asks for no numbers about a map or a process", () => {
    for (const kind of ["map", "process"] as const)
      expect(task1Checks("x", kind).map(check => check.id)).toEqual(["overview", "opinion"]);
  });
});
