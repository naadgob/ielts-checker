import type { ReactNode } from "react";
import { ThemeButton } from "../ThemeButton/ThemeButton";
import css from "./Band.module.css";

const teacherPlaces = [["students", "Students", "/teacher"], ["topics", "Topics", "/teacher/topics"]] as const;
const studentPlaces = [["home", "Topics", "/"], ["work", "My work", "/my-work"]] as const;
type Place = typeof teacherPlaces[number][0] | typeof studentPlaces[number][0];

/** The two places of the teacher or of the student. */
function Places({ current }: { current: Place }) {
  const places = studentPlaces.some(([id]) => id === current) ? studentPlaces : teacherPlaces;
  return <nav className={css.places}>
    {places.map(([id, label, href]) => <a key={id} href={href} aria-current={id === current ? "page" : undefined}>{label}</a>)}
  </nav>;
}

/** The first line of the student's own pages. */
export function StudentTop({ current }: { current: typeof studentPlaces[number][0] }) {
  return <div className={css.top}><Places current={current} /><ThemeButton /></div>;
}

/** The yellow spine of the teacher's screens. With current, the two places of the teacher stand instead of the title. */
export function Band({ title, wide, current, children }: {
  title: string; wide?: boolean; current?: typeof teacherPlaces[number][0]; children?: ReactNode;
}) {
  return <header className={wide ? css.band + " " + css.wide : css.band}>
    <div className={css.row}>
      <h1 className={current && "sr-only"}>{title}</h1>
      {current && <Places current={current} />}
      <div className={css.end}>
        {children}
        <ThemeButton />
      </div>
    </div>
  </header>;
}
