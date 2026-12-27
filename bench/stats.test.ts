import { describe, expect, it } from "vitest";
import { esc } from "./report";
import { compare, honestError, measure, type Checks, type Marked } from "./stats";

const essays: Marked[] = [6, 7, 5].map((band, i) => ({ id: "e" + i, task: 2, human: { band } }));
const checks: Checks = new Map([5.5, 6, 5].map((band, i) => ["e" + i, [{ band, criteria: {} }]]));
const errors = (...list: number[]) => new Map(list.map((error, i) => ["e" + i, error]));

describe("measure", () => {
  it("counts the error, the bias and the corrected error by hand", () => {
    const result = measure(essays, checks);
    expect(result.error).toBe(0.5);
    expect(result.bias).toBe(-0.5);
    expect(result.half).toBeCloseTo(2 / 3);
    expect(result.exact).toBeCloseTo(1 / 3);
    expect(result.big).toBeCloseTo(1 / 3);
    // Shifts from the other two essays: -0.5, -0.25, -0.75. Bands: 6, 6.25 to 6.5, 5.75 to 6. Errors: 0, 0.5, 1.
    expect(result.corrected).toBe(0.5);
    expect(result.averaged).toBeNull();
    expect(result.criteria).toEqual([]);
  });

  it("has no corrected error with two essays of a task", () => {
    expect(measure(essays.slice(0, 2), checks).corrected).toBeNull();
  });

  it("averages runs inside an essay first and leaves a missing essay out", () => {
    const runs: Checks = new Map([["e0", [{ band: 6, criteria: {} }, { band: 7, criteria: {} }]],
      ["e1", [{ band: 7, criteria: {} }]]]);
    const result = measure(essays, runs);
    expect(result.scored).toBe(2);
    expect(result.error).toBe(0.25);
    expect(result.spread).toBe(1);
    // e0: the runs give 6.5 together, e1 is exact.
    expect(result.averaged).toBe(0.25);
  });
});

describe("choosing", () => {
  it("calls a model worse only when the whole interval is above zero", () => {
    const best = errors(0.5, 0.5, 0.5);
    // Differences 0.5, 0.5, 1.
    expect(compare(best, errors(1, 1, 1.5)).worse).toBe(true);
    // Differences -0.5, 0.5, 0.
    expect(compare(best, errors(0, 1, 0.5))).toMatchObject({ difference: 0, worse: false });
  });

  it("picks the variant for an essay on the other essays", () => {
    // For e0 the others say B (0.5 against 1) and B is 1 there. For e1 and e2 they say A (0.5 against 0.75): 1 and 1.
    expect(honestError([errors(0, 1, 1), errors(1, 0.5, 0.5)])).toBe(1);
  });

  it("escapes text for the report", () => {
    expect(esc('<img onerror="x">&')).toBe("&#60;img onerror=&#34;x&#34;&#62;&#38;");
  });
});
