import type { ReactNode } from "react";
import css from "./Band.module.css";

/** The yellow spine of the teacher's screens. */
export function Band({ title, children }: { title: string; children?: ReactNode }) {
  return <header className={css.band}>
    <div className={css.row}>
      <h1>{title}</h1>
      {children}
    </div>
  </header>;
}
