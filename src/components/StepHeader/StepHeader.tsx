"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { stepHref, stepsOf, type StepId, type StepIds } from "@/lib/steps";
import { taskOf, type Task } from "@/lib/tasks";
import { formatLeft, pauseTimer, remainingMs, resetTimer, restartTimer, startTimer } from "@/lib/storage/timer";
import type { TimerState } from "@/types/draft";
import { ThemeButton, ThemeSwitch } from "../ThemeSwitch/ThemeSwitch";
import css from "./StepHeader.module.css";

export function useTimer(task: Task, timer: TimerState | undefined, onChange: (timer: TimerState) => void) {
  const state = timer ?? resetTimer(task);
  const [now, setNow] = useState(0);
  const left = remainingMs(state, now);
  const running = state.startedAt !== null && left > 0;

  useEffect(() => {
    if (!running) return;
    const tick = () => setNow(Date.now());
    tick();
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
  }, [running, state]);

  function toggle() {
    if (!timer) return;
    const time = Date.now();
    setNow(time);
    if (remainingMs(timer, time) === 0) onChange(restartTimer(task, time));
    else onChange(timer.startedAt === null ? startTimer(timer, time) : pauseTimer(timer, time));
  }

  const expired = left === 0;
  const action = expired ? "Restart" : running ? "Pause" : "Start";
  const time = formatLeft(left);
  return { expired, running, clock: <button className={css.timer} onClick={toggle}
    disabled={!timer} aria-label={expired ? "Restart timer" : action + " timer, " + time + " left"}>
    {time}<span>{action}</span>
  </button> };
}

type Props = {
  topic: string;
  current: StepId;
  ids: StepIds;
  clock?: ReactNode;
  children?: ReactNode;
  onNavigate?: () => void;
};

export function StepHeader({ topic, current, ids, clock, children, onNavigate }: Props) {
  const [open, setOpen] = useState(false);
  const menu = useRef<HTMLButtonElement>(null);
  const steps = stepsOf(taskOf(ids.questionId));
  const index = steps.findIndex(([step]) => step === current);

  return <header className={css.header}>
    <div className={css.band}>
      <div className={css.row}>
        <div className={css.back}>
          <Link className={css.topic} href="/" onNavigate={onNavigate}><span aria-hidden>‹</span> Topics</Link>
          <span className={css.name} title={topic}>{topic}</span>
        </div>
        <nav aria-label="Steps" onBlur={event => {
          if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
        }} onKeyDown={event => {
          if (event.key === "Escape" && open) {
            setOpen(false);
            menu.current?.focus();
          }
        }}>
          <button ref={menu} aria-expanded={open} aria-controls="steps" onClick={() => setOpen(!open)}>
            {index + 1} of {steps.length} <strong>{steps[index]?.[1]}</strong><svg aria-hidden width="16" height="16" viewBox="0 0 16 16"><path d="M3 6l5 5 5-5" fill="none" stroke="currentColor" strokeWidth="2"/></svg>
          </button>
          <ol id="steps" data-open={open}>
            {steps.map(([step, label]) => {
              const href = stepHref(step, ids);
              const active = step === current ? "step" : undefined;
              return <li key={step} data-current={active}>
                <Link href={href} aria-current={active} onNavigate={() => {
                  onNavigate?.();
                  setOpen(false);
                }}>{label}</Link>
              </li>;
            })}
            {/* Pressing a part must not take the focus from the menu before the press is over. */}
            <li className={css.menuTheme} onMouseDown={event => event.preventDefault()}><ThemeSwitch /></li>
          </ol>
        </nav>
        <div className={css.end}>
          {clock}
          <ThemeButton className={css.theme} />
        </div>
      </div>
    </div>
    {children && <div className={css.under}><div className={css.inner}>{children}</div></div>}
  </header>;
}
