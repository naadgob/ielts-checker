"use client";

import { useId, useRef, useState, useSyncExternalStore } from "react";
import { chooseTheme, themeEvent, type Theme } from "@/lib/theme";
import css from "./ThemeSwitch.module.css";

const themes: [Theme, string][] = [["auto", "Auto"], ["light", "Light"], ["dark", "Dark"]];

/** The head script listens first, so the page already has the new theme when these are told. */
function subscribe(changed: () => void) {
  window.addEventListener("storage", changed);
  window.addEventListener(themeEvent, changed);
  return () => {
    window.removeEventListener("storage", changed);
    window.removeEventListener(themeEvent, changed);
  };
}

const current = () => (document.documentElement.dataset.theme ?? "auto") as Theme;

export function ThemeSwitch() {
  const name = useId();
  const theme = useSyncExternalStore(subscribe, current, () => "auto" as const);
  return <fieldset className={css.theme}>
    <legend>Theme</legend>
    <div className={css.parts}>
      {themes.map(([value, label]) => <label key={value}>
        <input className="sr-only" type="radio" name={name} value={value} checked={theme === value}
          onChange={() => chooseTheme(value)} />
        <span>{label}</span>
      </label>)}
    </div>
  </fieldset>;
}

/** One button which holds the same choice, where a row has no room for it. */
export function ThemeButton({ className }: { className?: string }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  return <div className={css.menu + (className ? " " + className : "")} onBlur={event => {
    if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
  }} onKeyDown={event => {
    if (event.key === "Escape" && open) {
      setOpen(false);
      button.current?.focus();
    }
  }}>
    <button ref={button} type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>Theme</button>
    {/* Pressing a part must not take the focus from the menu before the press is over. */}
    <div id={id} className={css.drop} hidden={!open} onMouseDown={event => event.preventDefault()}><ThemeSwitch /></div>
  </div>;
}
