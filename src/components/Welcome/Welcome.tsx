import Link from "next/link";
import { Cover } from "../Cover/Cover";
import { ThemeSwitch } from "../ThemeSwitch/ThemeSwitch";
import css from "./Welcome.module.css";

export function Welcome() {
  return <Cover>
    <h2>Open your personal link</h2>
    <p>Your teacher sent you a link. Open it on this device to see your essays.</p>
    <Link className={css.teacher} href="/teacher/sign-in">I am a teacher</Link>
    <ThemeSwitch />
  </Cover>;
}
