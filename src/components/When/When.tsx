"use client";

import { useSyncExternalStore } from "react";

const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const subscribe = () => () => {};
const two = (number: number) => String(number).padStart(2, "0");

/** "26 Dec, 18:40" in the browser's time zone. The server does not know it, so it sends nothing. */
export function When({ iso, day }: { iso: string; day?: boolean }) {
  const mounted = useSyncExternalStore(subscribe, () => true, () => false);
  const date = new Date(iso);
  const text = `${date.getDate()} ${months[date.getMonth()]}`;
  return <time dateTime={iso}>{mounted ? day ? text : `${text}, ${two(date.getHours())}:${two(date.getMinutes())}` : ""}</time>;
}
