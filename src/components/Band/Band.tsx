import type { ReactNode } from "react";
import css from "./Band.module.css";

/** The yellow spine of the teacher's screens. */
export function Band({ title, wide, children }: { title: string; wide?: boolean; children?: ReactNode }) {
  return <header className={wide ? css.band + " " + css.wide : css.band}>
    <div className={css.row}>
      <h1>{title}</h1>
      {children}
    </div>
  </header>;
}
