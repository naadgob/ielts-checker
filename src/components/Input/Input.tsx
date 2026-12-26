import type { ComponentProps } from "react";
import css from "./Input.module.css";

/** A one-line field. TextField is a growing textarea, so it cannot hide a password or send a form on Enter. */
export function Input({ id, label, error, errorKey, ...props }: ComponentProps<"input"> & {
  id: string; label: string; error?: string; errorKey?: number;
}) {
  return <div className={css.field}>
    <label htmlFor={id}>{label}</label>
    <input id={id} aria-invalid={!!error} aria-describedby={error ? id + "-error" : undefined} {...props} />
    {error && <p key={errorKey} id={id + "-error"} className={css.error} role="alert">{error}</p>}
  </div>;
}
