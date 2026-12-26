import type { ReactNode } from "react";
import css from "./StepBar.module.css";

export function StepBar({ status, children }: { status?: string; children: ReactNode }) {
  return <div className={css.slot}>
    <div className={css.bar}>
      {status && <p className={css.status}>{status}</p>}
      {children}
    </div>
  </div>;
}
