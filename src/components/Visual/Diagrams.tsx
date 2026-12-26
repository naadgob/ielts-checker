import type { CSSProperties } from "react";
import type { Visual } from "@/types/content";
import css from "./Visual.module.css";

type Of<T extends Visual["type"]> = Extract<Visual, { type: T }>;

export function Table({ title, first, columns, rows, hideTitle }: Omit<Of<"table">, "type"> & { hideTitle?: boolean }) {
  return <table className={css.table}>
    <caption className={hideTitle ? "sr-only" : undefined}>{title}</caption>
    <thead><tr>
      {first ? <th scope="col">{first}</th> : <td />}
      {columns.map(column => <th key={column} scope="col">{column}</th>)}
    </tr></thead>
    <tbody>{rows.map(row => <tr key={row.name}>
      <th scope="row">{row.name}</th>
      {row.values.map((value, index) => <td key={index}>{value}</td>)}
    </tr>)}</tbody>
  </table>;
}

export function Process({ visual: { cycle, stages } }: { visual: Of<"process"> }) {
  return <>
    <ol className={css.process} data-cycle={cycle}>
      {stages.map((stage, index) => <li key={stage.title}>
        <span className={css.step} aria-hidden>{index + 1}</span>
        <div><strong>{stage.title}</strong><p>{stage.text}</p></div>
      </li>)}
    </ol>
    {cycle && <p className={css.again}>After step {stages.length} it starts again at step 1.</p>}
  </>;
}

export function Maps({ visual: { width, height, maps } }: { visual: Of<"maps"> }) {
  const percent = (value: number, of: number) => value / of * 100 + "%";
  return <div className={css.maps}>
    <div className={css.pair}>
      {maps.map(map => <div key={map.title} className={css.map}>
        <p className={css.mapTitle}>
          <strong>{map.title}</strong>
          <span aria-label="North is at the top" role="img">↑ N</span>
        </p>
        <ul className={css.ground} style={{ "--w": width, "--h": height } as CSSProperties}>
          {map.items.map(item => <li key={item.label} data-shape={item.shape}
            data-small={item.shape === "building" && item.w / width < .16 || undefined} style={{
            left: percent(item.x, width), top: percent(item.y, height), width: percent(item.w, width), height: percent(item.h, height),
          }}><span>{item.label}</span></li>)}
        </ul>
      </div>)}
    </div>
  </div>;
}
