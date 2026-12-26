import type { ComponentProps } from "react";
import type { TaskState } from "@/lib/tasks";
import css from "./TextField.module.css";

type Props = ComponentProps<"textarea"> & {
  id: string;
  label?: string;
  value: string;
  hint?: string;
  marker?: number;
  number?: number;
  state?: TaskState;
  compact?: boolean;
};

export function TaskNumber({ number, state }: { number: number; state?: TaskState }) {
  if (state !== "done") return <span className={css.number} data-state={state} aria-hidden>{number}</span>;
  return <span className={css.number} data-state={state} role="img" aria-label="Done">
    <svg aria-hidden width="16" height="16" viewBox="0 0 16 16"><path d="M3 8.5l3.5 3.5L13 4.5" fill="none" stroke="currentColor" strokeWidth="2" /></svg>
  </span>;
}

export function TextField({ id, label, hint, value, marker, number, state, compact, ...props }: Props) {
  return <>
    {label && <label className={number === undefined ? css.label : compact ? css.task + " " + css.compact : css.task} htmlFor={id}>
      {number !== undefined && <TaskNumber number={number} state={state} />}{label}
    </label>}
    {hint && <p id={id + "-hint"} className={number === undefined ? css.hint : css.taskHint}>{hint}</p>}
    <div className={css.input} data-marker={marker}>
      <div aria-hidden className={css.mirror}>{value}{" "}</div>
      <textarea id={id} value={value} aria-describedby={hint ? id + "-hint" : undefined} {...props} />
    </div>
  </>;
}
