"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { Button } from "../Button/Button";

export function CopyText({ text, label, fieldLabel, primary, className, select, copied = "Copied" }: {
  text: string; label: string; fieldLabel: string; primary?: boolean; className?: string;
  select?: () => void; copied?: string;
}) {
  const [result, setResult] = useState<"copied" | "fallback">();
  const field = useRef<HTMLTextAreaElement>(null);

  useLayoutEffect(() => {
    if (result !== "fallback") return;
    if (select) {
      select();
    } else {
      field.current?.focus({ preventScroll: true });
      field.current?.select();
    }
  }, [result, select]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setResult("copied");
    } catch {
      if (result === "fallback") {
        select?.();
        field.current?.focus({ preventScroll: true });
        field.current?.select();
      }
      setResult("fallback");
    }
  }

  return <>
    <Button className={className} primary={primary} onClick={copy}>{label}</Button>
    <p role="status">{result === "copied" ? copied : result === "fallback" ? "Press Copy on your keyboard or phone." : ""}</p>
    {result === "fallback" && !select && <textarea ref={field} value={text} readOnly aria-label={fieldLabel} rows={4} />}
  </>;
}
