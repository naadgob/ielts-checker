"use client";

import { useSyncExternalStore } from "react";
import { chooseTheme, nextTheme, themeEvent } from "@/lib/theme";
import css from "./ThemeButton.module.css";

const deviceDark = () => window.matchMedia("(prefers-color-scheme: dark)");

/** The head script listens first, so the page already has the new theme when these are told. */
function subscribe(changed: () => void) {
  const device = deviceDark();
  device.addEventListener("change", changed);
  window.addEventListener("storage", changed);
  window.addEventListener(themeEvent, changed);
  return () => {
    device.removeEventListener("change", changed);
    window.removeEventListener("storage", changed);
    window.removeEventListener(themeEvent, changed);
  };
}

function isDark() {
  const chosen = document.documentElement.dataset.theme;
  return chosen ? chosen === "dark" : deviceDark().matches;
}

/** One press changes the theme. Both icons are drawn and CSS shows one, so the right one is there before React. */
export function ThemeButton() {
  const dark = useSyncExternalStore(subscribe, isDark, () => false);
  const label = dark ? "Light theme" : "Dark theme";
  return <button type="button" className={css.button} aria-label={label} title={label}
    onClick={() => chooseTheme(nextTheme(isDark(), deviceDark().matches))}>
    <svg aria-hidden width="20" height="20" viewBox="0 0 20 20" fill="none" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path className={css.moon} d="M17 11.5A7 7 0 1 1 8.5 3 5.6 5.6 0 0 0 17 11.5Z" />
      <g className={css.sun}>
        <circle cx="10" cy="10" r="3.5" />
        <path d="M10 1.5v1.5M10 17v1.5M1.5 10H3M17 10h1.5M4 4l1 1M15 15l1 1M4 16l1-1M15 5l1-1" />
      </g>
    </svg>
  </button>;
}
