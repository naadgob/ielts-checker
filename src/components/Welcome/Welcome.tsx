import Link from "next/link";
import { Cover } from "../Cover/Cover";
import css from "./Welcome.module.css";

export function Welcome() {
  return <Cover>
    <h2>Open your personal link</h2>
    <p>Your teacher sent you a link. Open it on this device to see your essays.</p>
    <p>If you lost your link, ask your teacher to send it again. Keep it private.</p>
    <Link className={css.teacher} href="/teacher/sign-in">I am a teacher</Link>
  </Cover>;
}
