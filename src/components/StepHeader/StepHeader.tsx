import { useEffect, useRef, useState, type ReactNode } from "react";
import { formatLeft, pauseTimer, remainingMs, startTimer } from "@/lib/storage/timer";
import type { TimerState } from "@/types/draft";
import css from "./StepHeader.module.css";

export function useTimer() {
  const [timer, setTimer] = useState<TimerState>({remainingMs: 2400000, startedAt: null});
  const [now, setNow] = useState(0);
  const running = timer.startedAt !== null;
  const left = remainingMs(timer, now);
  useEffect(() => {
    if (!running) return;
    const tick = () => {
      const time = Date.now();
      setNow(time);
      if (!remainingMs(timer, time)) setTimer(pauseTimer(timer, time));
    };
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
  }, [running, timer]);

  function toggle() {
    const time = Date.now();
    setNow(time);
    setTimer(running ? pauseTimer(timer, time) : startTimer(timer, time));
  }
  const action = running ? "Pause" : "Start";
  const time = formatLeft(left);
  return { expired: left === 0, clock: <button className={css.timer} onClick={toggle}
    disabled={!left} aria-label={action + " timer, " + time + " left"}>
    {time}<span>{action}</span>
  </button> };
}

export function StepHeader({topic, clock, children}: {topic: string; clock: ReactNode; children: ReactNode}) {
  const [open, setOpen] = useState(false);
  const menu = useRef<HTMLButtonElement>(null);
  return <header className={css.header}>
    <div className={css.band}>
      <div className={css.row}>
        <a href="/" title={topic}><span aria-hidden>‹</span> {topic}</a>
        <nav aria-label="Steps" onBlur={() => setOpen(false)} onKeyDown={e => {
          if (e.key === "Escape") { setOpen(false); menu.current?.focus(); }
        }}>
          <button ref={menu} aria-expanded={open} aria-controls="steps" onClick={() => setOpen(!open)}>
            5 of 6 <strong>Write</strong><svg aria-hidden width="16" height="16" viewBox="0 0 16 16"><path d="M3 6l5 5 5-5" fill="none" stroke="currentColor" strokeWidth="2"/></svg>
          </button>
          <ol id="steps" data-open={open}>
            {["Read","Question","Ideas","Plan","Write","Check"].map(step =>
              <li key={step} aria-current={step === "Write" ? "step" : undefined}>{step}</li>)}
          </ol>
        </nav>
        {clock}
      </div>
    </div>
    <div className={css.under}>
      <div className={css.inner}>{children}</div>
    </div>
  </header>;
}
