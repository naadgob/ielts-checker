"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { Button } from "../Button/Button";

export function CopyText({ text, label, fieldLabel, primary, className, select, copied = "Copied" }: {
  text: string; label: string; fieldLabel: string; primary?: boolean; className?: string;
  select?: () => void; copied?: string;
}) {
  const [attempt, setAttempt] = useState<{ text: string; result: "copied" | "fallback" }>();
  const result = attempt?.text === text ? attempt.result : undefined;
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
      setAttempt({ text, result: "copied" });
    } catch {
      if (result === "fallback") {
        select?.();
        field.current?.focus({ preventScroll: true });
        field.current?.select();
      }
      setAttempt({ text, result: "fallback" });
    }
  }

  return <>
    <Button className={className} primary={primary} onClick={copy}>{label}</Button>
    <p role="status">{result === "copied" ? copied : result === "fallback" ? "Press Copy on your keyboard or phone." : ""}</p>
    {result === "fallback" && !select && <textarea ref={field} value={text} readOnly aria-label={fieldLabel} rows={4} />}
  </>;
}
