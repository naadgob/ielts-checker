import type { ReactNode } from "react";
import { ThemeButton } from "../ThemeSwitch/ThemeSwitch";
import css from "./Band.module.css";

/** The yellow spine of the teacher's screens. */
const places = [["students", "Students", "/teacher"], ["topics", "Topics", "/teacher/topics"]] as const;

/** With current, the two places of the teacher stand instead of the title. */
export function Band({ title, wide, current, children }: {
  title: string; wide?: boolean; current?: typeof places[number][0]; children?: ReactNode;
}) {
  return <header className={wide ? css.band + " " + css.wide : css.band}>
    <div className={css.row}>
      <h1 className={current && "sr-only"}>{title}</h1>
      {current && <nav className={css.places}>
        {places.map(([id, label, href]) => <a key={id} href={href} aria-current={id === current ? "page" : undefined}>{label}</a>)}
      </nav>}
      <div className={css.end}>
        <ThemeButton />
        {children}
      </div>
    </div>
  </header>;
}
