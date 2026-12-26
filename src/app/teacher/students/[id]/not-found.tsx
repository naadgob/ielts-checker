import Link from "next/link";
import { Band } from "@/components/Band/Band";
import css from "@/components/TeacherWorks/TeacherWorks.module.css";
import { privateMetadata } from "../../../private-metadata";

export const metadata = privateMetadata;

export default function NotFound() {
  return <>
    <Band title="Not found" />
    <main className={css.page}>
      <div className={css.column}>
        <p>There is no such student or work.</p>
        <Link className={css.link} href="/teacher">Go to Students</Link>
      </div>
    </main>
  </>;
}
