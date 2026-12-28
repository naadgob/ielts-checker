"use client";

import type { MouseEvent, ReactNode } from "react";
import { flushSync } from "react-dom";
import css from "./Fold.module.css";

/** A row that folds its section. With wideOpen it is always open, with no button, from 1100px. */
export function Fold({ id, title, sub, note, open, onToggle, wideOpen, children }: {
  id: string; title: ReactNode; /** A second line under the title. */ sub?: ReactNode; note?: ReactNode; open: boolean; onToggle: () => void; wideOpen?: boolean; children: ReactNode;
}) {
  function press(event: MouseEvent<HTMLButtonElement>) {
    const row = event.currentTarget;
    const top = row.getBoundingClientRect().top;
    flushSync(onToggle);
    window.scrollBy({ top: row.getBoundingClientRect().top - top, behavior: "instant" });
  }

  return <div className={wideOpen ? css.fold + " " + css.wideOpen : css.fold}>
    <h3 className={css.heading}>
      <button type="button" aria-expanded={open} aria-controls={id} onClick={press}>
        <span className={css.title}>{title}{sub && <span className={css.sub}>{" "}{sub}</span>}</span>{" "}{note}
        <svg aria-hidden width="16" height="16" viewBox="0 0 16 16"><path d="M3 6l5 5 5-5" fill="none" stroke="currentColor" strokeWidth="2" /></svg>
      </button>
      {wideOpen && <span className={css.plain}><span className={css.title}>{title}</span>{" "}{note}</span>}
    </h3>
    <div id={id} className={css.body} data-open={open}>{children}</div>
  </div>;
}
