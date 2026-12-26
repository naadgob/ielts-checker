"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

export function useInlinePanel<T>(fallback?: { value: T; trigger: () => HTMLElement | undefined }) {
  const [active, setActive] = useState<{ value: T; trigger: HTMLElement } | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const selected = active?.value ?? (dismissed ? undefined : fallback?.value);
  const trigger = selected === undefined ? undefined : active?.trigger ?? fallback?.trigger();
  const panel = useRef<HTMLElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);

  const close = useCallback(() => {
    trigger?.focus({ preventScroll: true });
    setDismissed(true);
    setActive(null);
  }, [trigger]);

  useLayoutEffect(() => {
    if (!active) return;
    heading.current?.focus({ preventScroll: true });
    if (!matchMedia("(width < 1100px)").matches || !panel.current) return;
    const fragment = active.trigger.getBoundingClientRect();
    const top = panel.current.getBoundingClientRect().top;
    if (fragment.bottom + 12 > top) window.scrollBy(0, fragment.bottom + 12 - top);
  }, [active]);

  useEffect(() => {
    if (selected === undefined) return;
    function keydown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        close();
      }
    }
    window.addEventListener("keydown", keydown);
    return () => window.removeEventListener("keydown", keydown);
  }, [selected, close]);

  return { active, setActive, selected, panel, heading, close };
}
