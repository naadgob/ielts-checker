"use client";

import { useRef, type KeyboardEvent, type ReactNode } from "react";
import { flushSync } from "react-dom";
import css from "./Tabs.module.css";

type Tab<T> = { id: T; label: string; count?: number | string; tone?: "fix" };

export function Tabs<T extends string>({ label, tabs, selected, sticky, onChange, place, children }: {
  label: string; tabs: Tab<T>[]; selected: T; sticky?: boolean; onChange: (id: T) => void;
  /** Return true after restoring a scroll position of your own. */
  place?: (id: T) => boolean;
  /** An action at the end of the row, from 700px. */
  children?: ReactNode;
}) {
  const bar = useRef<HTMLDivElement>(null);

  function select(id: T) {
    const row = bar.current;
    if (!row || id === selected) return;
    flushSync(() => onChange(id));
    // After onChange: closing a panel there moves focus into the tab we are leaving.
    row.querySelector<HTMLElement>("#" + id + "-tab")?.focus({ preventScroll: true });
    if (place?.(id)) return;
    const panel = document.getElementById(id + "-panel");
    if (!panel) return;
    const gap = panel.getBoundingClientRect().top - row.getBoundingClientRect().bottom;
    if (gap < 0) window.scrollBy({ top: gap, behavior: "instant" });
  }

  function move(event: KeyboardEvent) {
    const current = tabs.findIndex(tab => tab.id === selected);
    const next = event.key === "ArrowRight" ? current + 1 : event.key === "ArrowLeft" ? current - 1
      : event.key === "Home" ? 0 : event.key === "End" ? tabs.length - 1 : null;
    if (next === null) return;
    event.preventDefault();
    select(tabs[(next + tabs.length) % tabs.length]!.id);
  }

  return <div ref={bar} className={sticky ? css.bar + " " + css.sticky : css.bar}>
    <div role="tablist" aria-label={label} className={css.list} onKeyDown={move}>
      {tabs.map(({ id, label, count, tone }) => <button key={id} type="button" role="tab" id={id + "-tab"}
        aria-selected={id === selected} aria-controls={id + "-panel"} tabIndex={id === selected ? 0 : -1}
        onClick={() => select(id)}>
        {label}{count !== undefined && <>{" "}<span className={css.count} data-tone={tone}>{count}</span></>}
      </button>)}
    </div>
    {children && <div className={css.action}>{children}</div>}
  </div>;
}

export function TabPanel({ id, selected, children }: { id: string; selected: string; children: ReactNode }) {
  return <div id={id + "-panel"} role="tabpanel" aria-labelledby={id + "-tab"} hidden={id !== selected}>{children}</div>;
}
