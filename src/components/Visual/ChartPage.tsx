"use client";

import { useId, useState, type ReactNode } from "react";
import { drawingNames } from "@/lib/taskText";
import type { Task1 } from "@/types/content";
import { Fold } from "../Fold/Fold";
import { Visual } from "./Visual";
import css from "./ChartPage.module.css";

/** A step page. With a drawing, from 1100px the drawing stands beside the step. */
export function ChartPage({ chart, className, children }: { chart?: Task1; className?: string; children: ReactNode }) {
  if (!chart) return <main className={className}>{children}</main>;
  return <main className={className + " " + css.page}>
    <div className={css.step}>{children}</div>
    <aside className={css.side} aria-label={drawingNames[chart.kind]}><Visual task={chart} /></aside>
  </main>;
}

/** The drawing inside the step, below 1100px. With "always" it has no other place and stays. */
export function ChartFold({ chart, defaultOpen = false, always, ...controlled }: {
  chart?: Task1; defaultOpen?: boolean; always?: boolean;
  /** Both of them when the screen opens the drawing itself. */
  open?: boolean; onToggle?: () => void;
}) {
  const id = useId();
  const [own, setOwn] = useState(defaultOpen);
  const open = controlled.open ?? own;
  if (!chart) return null;
  return <div className={always ? css.alone : css.fold}>
    <Fold id={id} title={drawingNames[chart.kind]} open={open} onToggle={controlled.onToggle ?? (() => setOwn(!open))}>
      <Visual task={chart} />
    </Fold>
  </div>;
}
