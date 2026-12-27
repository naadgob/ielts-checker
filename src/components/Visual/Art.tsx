import drawings from "../../../content/task1/drawings.json";
import css from "./Visual.module.css";

type Size = { width: number; height: number };
const sizes: Record<string, Size> = Object.assign({}, ...Object.values(drawings).map(task => task.files));

/** A drawing of scripts/charts/draw.py. Both themes stand in the page: the hidden one is never loaded. */
export function Art({ id, title }: { id: string; title: string }) {
  return (["light", "dark"] as const).map(theme => {
    const wide = `${id}-${theme}-wide.svg`, narrow = `${id}-${theme}-narrow.svg`;
    return <picture key={theme} className={css.art} data-art={theme}>
      <source media="(width < 700px)" srcSet={"/task1/" + narrow} width={sizes[narrow]!.width} height={sizes[narrow]!.height} />
      <img src={"/task1/" + wide} width={sizes[wide]!.width} height={sizes[wide]!.height} alt={title} loading="lazy" />
    </picture>;
  });
}
