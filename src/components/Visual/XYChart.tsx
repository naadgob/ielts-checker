import type { Visual } from "@/types/content";
import { useWidth, wrap } from "./useWidth";
import css from "./Visual.module.css";

type Props = { visual: Extract<Visual, { type: "line" | "bar" }> };

// Series differ without colour: dash and point for lines, fill for bars.
const dashes = ["", "8 5", "2 4"];

function Point({ index, x, y }: { index: number; x: number; y: number }) {
  if (index === 0) return <circle cx={x} cy={y} r="4.5" />;
  if (index === 1) return <rect x={x - 4} y={y - 4} width="8" height="8" />;
  return <path d={`M${x} ${y - 5.5}L${x + 5.5} ${y + 4}H${x - 5.5}Z`} />;
}

/** A round step which gives five or fewer parts. */
function roundStep(max: number) {
  const raw = max / 5;
  const unit = 10 ** Math.floor(Math.log10(raw));
  return unit * [1, 2, 5, 10].find(factor => factor * unit >= raw)!;
}

export function XYChart({ visual: { type, title, yTitle, x, series } }: Props) {
  const [ref, width] = useWidth();
  const line = type === "line";
  const size = width < 420 ? 12 : 14;
  const letter = size * .57;
  const max = Math.max(...series.flatMap(item => item.values));
  const step = roundStep(max);
  const top = Math.ceil(max / step) * step;
  const left = Math.ceil(String(top).length * letter) + 8;
  const right = line ? Math.ceil(Math.max(...series.map(item => item.name.length)) * letter) : 0;
  const plot = width - left - right;
  const group = plot / x.length;
  const height = width < 420 ? 210 : 260;
  const names = x.map(name => wrap(name, Math.floor((line ? plot / (x.length - 1) : group) / letter)));
  const bottom = Math.max(...names.map(lines => lines.length)) * (size + 3) + 10;
  const py = (value: number) => 10 + height * (1 - value / top);
  const px = (index: number) => left + (line ? 14 + index * (plot - 28) / (x.length - 1) : group * (index + .5));
  const bar = Math.min(40, group * .76 / series.length);

  // The names at the ends of the lines, moved apart where two lines end close together.
  const ends = series.map((item, index) => ({ index, name: item.name, at: py(item.values.at(-1)!), y: 0 }))
    .sort((a, b) => a.at - b.at);
  ends.forEach((end, i) => { end.y = Math.max(end.at, i ? ends[i - 1]!.y + size + 4 : 0); });

  return <>
    <p className={css.axis}>{yTitle}</p>
    {!line && series.length > 1 && <ul className={css.legend}>
      {series.map((item, index) => <li key={item.name}><span data-series={index} />{item.name}</li>)}
    </ul>}
    <div ref={ref} className={css.plot}>
      {width > 0 && <svg role="img" aria-label={title} width={width} height={10 + height + bottom} style={{ fontSize: size }}>
        {Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step).map(value => <g key={value}>
          <line className={value ? css.grid : css.base} x1={left} x2={width - right} y1={py(value)} y2={py(value)} />
          <text x={left - 6} y={py(value)} dy=".35em" textAnchor="end">{value}</text>
        </g>)}
        {names.map((lines, index) => <text key={index} x={px(index)} y={10 + height + size + 6} textAnchor="middle">
          {lines.map((part, i) => <tspan key={i} x={px(index)} dy={i ? size + 3 : 0}>{part}</tspan>)}
        </text>)}
        {line ? series.map((item, s) => <g key={item.name}>
          <polyline className={css.series} strokeDasharray={dashes[s]}
            points={item.values.map((value, i) => px(i) + "," + py(value)).join(" ")} />
          {item.values.map((value, i) => <Point key={i} index={s} x={px(i)} y={py(value)} />)}
        </g>) : series.map((item, s) => item.values.map((value, i) =>
          <rect key={s + "-" + i} className={s ? css.open : undefined} width={bar - 2} height={height * value / top}
            x={px(i) + (s - series.length / 2) * bar + 1} y={py(value)} />))}
        {line && ends.map(end => {
          const from = px(x.length - 1);
          return <g key={end.name}>
            {end.y - end.at > 3 && <line className={css.base} x1={from + 6} y1={end.at} x2={from + 10} y2={end.y} />}
            <text className={css.name} x={from + 11} y={end.y} dy=".35em">{end.name}</text>
          </g>;
        })}
      </svg>}
    </div>
  </>;
}
