import { markPhrase } from "@/lib/essay/mark";
import css from "./Example.module.css";

/** An example sentence in the reading type, with the phrase it shows in ink. */
export function Example({ text, phrase }: { text: string; phrase: string }) {
  return <span className={css.example}>
    {markPhrase(text, phrase).map((piece, index) => piece.hit ? <b key={index}>{piece.text}</b> : piece.text)}
  </span>;
}
