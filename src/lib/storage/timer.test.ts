import { expect, it } from "vitest";
import { formatLeft, startTimer, pauseTimer, remainingMs, restartTimer } from "./timer";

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

it.each([[1, 20], [2, 40]] as const)("restarts Task %i at full time and counts down", (task, minutes) => {
  const now = 10_000;
  const timer = restartTimer(task, now);
  const total = minutes * 60_000;
  expect(remainingMs(timer, now)).toBe(total);
  expect(remainingMs(timer, now + 1_000)).toBe(total - 1_000);
});
