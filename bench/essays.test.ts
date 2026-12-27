import { describe, expect, it } from "vitest";
import { loadEssays } from "./essays";
import { folderWith, png, task2 } from "./helpers";

describe("loadEssays", () => {
  it("reads the picture and counts the band from the criteria", async () => {
    const folder = await folderWith({
      "m.png": png,
      "a.json": { task: 1, question: "Describe the chart.", essay: "Text.", picture: "m.png",
        criteria: { task: 6, coherence: 7, vocabulary: 6, grammar: 6 } },
    });
    const [essay] = (await loadEssays(folder)).essays;
    expect(essay!.input.picture).toEqual({ type: "image/png", data: png.toString("base64") });
    expect(essay!.human.band).toBe(6.5);
  });

  it.each([
    ["a Task 1 without data or picture", { ...task2("x"), task: 1 }, /graded\/a\.json: picture/],
    ["a band of 6.3", task2("x", { band: 6.3 }), /graded\/a\.json: band/],
    ["no bands at all", task2("x", { band: undefined }), /graded\/a\.json: band/],
    ["a picture that is not one", { ...task2("x"), task: 1, picture: "b.txt" }, /graded\/a\.json: picture/],
    ["a misspelled field", task2("x", { criterias: {} }), /graded\/a\.json: .*criterias/],
  ])("stops on %s", async (_name, file, message) => {
    await expect(loadEssays(await folderWith({ "a.json": file, "b.txt": "text" }))).rejects.toThrow(message);
  });

  it("stops when an example is the essay under test", async () => {
    const copy = task2("x");
    const folder = await folderWith({
      "a.json": copy, "anchors/e.json": { ...copy, essay: "  " + copy.essay.toUpperCase().replaceAll(" ", "  ") },
    });
    await expect(loadEssays(folder)).rejects.toThrow(/anchors\/e\.json: essay/);
  });
});
