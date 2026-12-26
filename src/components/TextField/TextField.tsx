import type { ComponentProps } from "react";
import css from "./TextField.module.css";

type Props = ComponentProps<"textarea"> & {
  id: string;
  label: string;
  value: string;
  hint?: string;
  marker?: number;
};

export function TextField({ id, label, hint, value, marker, ...props }: Props) {
  return <>
    <label className={css.label} htmlFor={id}>{label}</label>
    {hint && <p id={id + "-hint"} className={css.hint}>{hint}</p>}
    <div className={css.input} data-marker={marker}>
      <div aria-hidden className={css.mirror}>{value}{" "}</div>
      <textarea id={id} value={value} aria-describedby={hint ? id + "-hint" : undefined} {...props} />
    </div>
  </>;
}
