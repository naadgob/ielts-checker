import type { ReactNode } from "react";
import css from "./StepIntro.module.css";

export function StepIntro({ title, children }: { title: string; children?: ReactNode }) {
  return <div className={css.intro}>
    <h1>{title}</h1>
    {children && <p>{children}</p>}
  </div>;
}
