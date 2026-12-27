import type { ReactNode } from "react";
import { ThemeButton } from "../ThemeButton/ThemeButton";
import css from "./Cover.module.css";

/** The yellow cover of the book with a short page under it. */
export function Cover({ children }: { children: ReactNode }) {
  return <main>
    <div className={css.cover}>
      <div className={css.column + " " + css.top}>
        <div>
          <h1>Idea to essay</h1>
          <p>IELTS Writing, one step at a time</p>
        </div>
        <ThemeButton />
      </div>
    </div>
    <div className={css.page}><div className={css.column + " " + css.content}>{children}</div></div>
  </main>;
}
