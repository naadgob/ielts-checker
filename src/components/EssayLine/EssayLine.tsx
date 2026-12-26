import type { OutlineParagraph, ParagraphSlot } from "@/lib/essay/outline";
import css from "./EssayLine.module.css";

const labels = {intro: "Intro", "body-1": "Body 1", "body-2": "Body 2", conclusion: "Conclusion"};
const slots: ParagraphSlot[] = ["intro", "body-1", "body-2", "conclusion"];

export function segments(outline: OutlineParagraph[]) {
  return Array.from({length: Math.max(4, outline.length)}, (_, i) => {
    const slot = outline[i]?.slot ?? slots[i] ?? "extra";
    const words = outline[i]?.words ?? 0;
    return {
      slot, words,
      label: slot === "extra" ? "Paragraph " + (i + 1) : labels[slot],
      size: Math.max(words, slot === "intro" || slot === "conclusion" ? 40 : 85),
    };
  });
}

type Props = {parts: ReturnType<typeof segments>; current: number; jump: (index: number) => void};
export function EssayLine({parts, current, jump}: Props) {
  const total = parts.reduce((sum, p) => sum + p.words, 0);
  return <div className={css.line}>
    <span className={css.current} data-slot={parts[current]?.slot}>{parts[current]?.label}</span>
    <div className={css.track} style={{gridTemplateColumns: parts.map(p => "minmax(32px," + p.size + "fr)").join(" ")}}>
      {parts.map(({label, slot, size, words}, i) =>
        <button key={i} aria-label={label + ", " + words + " words"} aria-current={i === current || undefined}
          onMouseDown={e => { if (document.activeElement?.tagName === "TEXTAREA") e.preventDefault(); }}
          onClick={() => jump(i)} data-slot={slot} title={label}>
          <span className={css.label}>{label}</span>
          <span className={css.bar}><span style={{transform: "scaleX(" + words / size + ")"}} /></span>
        </button>)}
    </div>
    <span className={css.count}>{total} / 250</span>
  </div>;
}
