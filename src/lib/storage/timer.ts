import { shapes } from "@/lib/plan/shape";
import type { Task } from "@/lib/tasks";
import type { TimerState } from "@/types/draft";

export function remainingMs(timer: TimerState, now: number) {
  const elapsed = timer.startedAt === null ? 0 : Math.max(0, now - timer.startedAt);
  return Math.max(0, timer.remainingMs - elapsed);
}

export function startTimer(timer: TimerState, now: number): TimerState {
  if (timer.startedAt !== null || timer.remainingMs <= 0) return timer;
  return { ...timer, startedAt: now };
}

export function pauseTimer(timer: TimerState, now: number): TimerState {
  if (timer.startedAt === null) return timer;
  return { remainingMs: remainingMs(timer, now), startedAt: null };
}

export function formatLeft(ms: number) {
  const seconds = Math.ceil(Math.max(0, ms) / 1000);
  return [Math.floor(seconds / 60), seconds % 60].map(n => String(n).padStart(2, "0")).join(":");
}

export function resetTimer(task: Task): TimerState {
  return { remainingMs: shapes[task].minutes * 60 * 1000, startedAt: null };
}

export function restartTimer(task: Task, now: number): TimerState {
  return startTimer(resetTimer(task), now);
}
