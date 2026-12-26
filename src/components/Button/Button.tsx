import type { ComponentProps } from "react";
import css from "./Button.module.css";

export function Button({primary, className = "", ...props}: ComponentProps<"button"> & {primary?: boolean}) {
  return <button type="button" className={[css.button, primary && css.primary, className].filter(Boolean).join(" ")} {...props} />;
}
