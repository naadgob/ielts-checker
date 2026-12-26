import type { ReactNode } from "react";
import css from "./StepBar.module.css";

export function StepBar({ status, live, children }: { status?: string; live?: boolean; children: ReactNode }) {
  return <div className={css.slot}>
    <div className={css.bar}>
      {status && <p className={css.status} role={live ? "status" : undefined}>{status}</p>}
      {children}
    </div>
  </div>;
}
