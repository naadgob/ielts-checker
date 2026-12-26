import { useEffect, useRef, useState } from "react";

/** The drawings are made in real pixels, so their text never shrinks. Zero until measured. */
export function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      // A folded drawing has no width: keep the last one.
      if (entry?.contentRect.width) setWidth(Math.floor(entry.contentRect.width));
    });
    if (ref.current) observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}

/** Words put into lines of at most `length` characters. A longer word keeps its own line. */
export function wrap(text: string, length: number) {
  const lines: string[] = [];
  for (const word of text.split(" ")) {
    const last = lines.at(-1);
    if (last !== undefined && last.length + word.length < length) lines[lines.length - 1] = last + " " + word;
    else lines.push(word);
  }
  return lines;
}
