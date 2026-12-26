import { expect, it } from "vitest";
import { formatLeft, startTimer, pauseTimer, remainingMs } from "./timer";

it.each([[2400000,"40:00"],[61000,"01:01"],[500,"00:01"],[0,"00:00"]])("formats %i", (ms,value) => {
  expect(formatLeft(ms)).toBe(value);
});

it("keeps elapsed time across pauses and clamps at zero", () => {
  const timer = { remainingMs: 1000, startedAt: null };
  const running = startTimer(timer,0);
  expect(startTimer(running,300)).toBe(running);
  const paused = pauseTimer(running,400);
  expect(pauseTimer(paused,600)).toBe(paused);
  expect(remainingMs(paused,5000)).toBe(600);
  expect(remainingMs(startTimer(paused,5000),5601)).toBe(0);
});
