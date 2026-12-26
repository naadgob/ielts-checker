import type { ComponentProps } from "react";
import css from "./TextField.module.css";

type Props = ComponentProps<"textarea"> & {
  id: string;
  label?: string;
  value: string;
  hint?: string;
  marker?: number;
  number?: number;
  compact?: boolean;
};

export function TextField({ id, label, hint, value, marker, number, compact, ...props }: Props) {
  return <>
    {label && <label className={number === undefined ? css.label : compact ? css.task + " " + css.compact : css.task} htmlFor={id}>
      {number !== undefined && <span className={css.number} aria-hidden>{number}</span>}{label}
    </label>}
    {hint && <p id={id + "-hint"} className={number === undefined ? css.hint : css.taskHint}>{hint}</p>}
    <div className={css.input} data-marker={marker}>
      <div aria-hidden className={css.mirror}>{value}{" "}</div>
      <textarea id={id} value={value} aria-describedby={hint ? id + "-hint" : undefined} {...props} />
    </div>
  </>;
}
