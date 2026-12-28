import Link from "next/link";
import { shortenQuote } from "@/lib/review/criteria";
import type { TextRange } from "@/types/essay";
import button from "../Button/Button.module.css";
import css from "./ResultScreen.module.css";

/** What the tabs share about the essay: its words at a place, and a way there. */
export type Places = {
  text: (at: TextRange) => string;
  /** The name the paragraph has in the essay, such as "Body 1". */
  paragraph: (at: TextRange) => string;
  show: (at: TextRange) => void;
};

export function QuoteLink({ at, places }: { at: TextRange; places: Places }) {
  return <button type="button" className={css.quoteLink} onClick={() => places.show(at)}>
    “{shortenQuote(places.text(at))}” · {places.paragraph(at)}
  </button>;
}

export function ImproveLink({ href }: { href: string }) {
  return <Link className={button.button + " " + button.primary + " " + css.action} href={href}>Improve my essay</Link>;
}
