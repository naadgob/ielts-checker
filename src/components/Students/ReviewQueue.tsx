"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { taskOf } from "@/lib/tasks";
import { submittedHref } from "@/lib/submissions";
import type { QueueItem } from "@/server/submissions";
import { When } from "../When/When";
import css from "./Students.module.css";

export function ReviewQueue({ queue }: { queue: QueueItem[] }) {
  const router = useRouter();
  useEffect(() => {
    // Without a connection a refresh reloads the whole page and shows a browser error.
    const refresh = () => { if (navigator.onLine) router.refresh(); };
    window.addEventListener("focus", refresh);
    window.addEventListener("online", refresh);
    return () => {
      window.removeEventListener("focus", refresh);
      window.removeEventListener("online", refresh);
    };
  }, [router]);
  const [showAll, setShowAll] = useState(false);
  return <section className={css.queue} aria-labelledby="queue-heading">
    <h2 id="queue-heading">To review <span className={css.count}>{queue.length}</span></h2>
    {queue.length === 0 ? <p>Nothing to review.</p> : <ul id="review-queue" className={css.list}>
      {(showAll ? queue : queue.slice(0, 5)).map(item => <li key={item.id}>
        <Link href={submittedHref(item.studentId, item.id)} prefetch={false} className={css.queueRow}>
          <span><strong>{item.name}</strong><span>{taskOf(item.questionId) === 1 ? "Task 1: " : ""}{item.topic}</span></span>
          <span className={css.queueMeta}>{item.words} words<When iso={item.submittedAt} /></span>
        </Link>
      </li>)}
    </ul>}
    {queue.length > 5 && <button type="button" className={css.quiet} aria-expanded={showAll} aria-controls="review-queue"
      onClick={() => setShowAll(!showAll)}>{showAll ? "Show fewer" : "Show all"}</button>}
  </section>;
}
