import type { Visual } from "@/types/content";
import { useWidth, wrap } from "./useWidth";
import css from "./Visual.module.css";

type Pies = Extract<Visual, { type: "pies" }>;
type Label = { lines: string[]; angle: number; side: 1 | -1; y: number; height: number };

const size = 13, row = 16, gap = 6;

function Pie({ title, parts, width }: Pies["charts"][number] & { width: number }) {
  const side = Math.min(104, Math.max(76, width * .27));
  const radius = Math.min(90, width / 2 - side - 14);
  const total = parts.reduce((sum, part) => sum + part.value, 0);
  let before = 0;
  const slices = parts.map(part => {
    const from = before / total * 2 * Math.PI;
    before += part.value;
    return { ...part, from, to: before / total * 2 * Math.PI };
  });
  const labels: Label[] = slices.map(({ name, value, from, to }) => {
    const angle = (from + to) / 2;
    const lines = wrap(name + " " + value + "%", Math.floor(side / (size * .56)));
    return { lines, angle, side: Math.sin(angle) >= 0 ? 1 : -1, height: lines.length * row, y: 0 };
  });

  // Each side is a column: a label goes level with its slice, then moves off its neighbours.
  const columns = [1, -1].map(half => labels.filter(label => label.side === half)
    .sort((a, b) => Math.cos(b.angle) - Math.cos(a.angle)));
  const stack = Math.max(...columns.map(column => column.reduce((sum, label) => sum + label.height + gap, 0)));
  const height = Math.max(2 * radius + 40, stack);
  const middle = height / 2;
  for (const column of columns) {
    let free = 0;
    for (const label of column) {
      label.y = Math.max(free, middle - Math.cos(label.angle) * (radius + 16) - label.height / 2);
      free = label.y + label.height + gap;
    }
    let limit = height;
    for (const label of [...column].reverse()) {
      label.y = Math.min(label.y, limit - label.height);
      limit = label.y - gap;
    }
  }

  // Angles run from twelve o'clock, as a clock hand does.
  const at = (angle: number, r: number) => [width / 2 + Math.sin(angle) * r, middle - Math.cos(angle) * r] as const;

  return <div>
    <p className={css.pieTitle}>{title}</p>
    <svg role="img" aria-label={"Pie chart, " + title} width={width} height={height} style={{ fontSize: size }}>
      {slices.map(({ name, from, to }, index) => <path key={name} className={index % 2 ? css.shade : css.slice}
        d={`M${at(0, 0)}L${at(from, radius)}A${radius} ${radius} 0 ${to - from > Math.PI ? 1 : 0} 1 ${at(to, radius)}Z`} />)}
      {labels.map(label => {
        const x = width / 2 + label.side * (radius + 14);
        return <g key={label.lines.join()}>
          <polyline className={css.leader}
            points={`${at(label.angle, radius - 4)} ${at(label.angle, radius + 6)} ${x - label.side * 2},${label.y + label.height / 2}`} />
          <text textAnchor={label.side === 1 ? "start" : "end"}>
            {label.lines.map((line, i) => <tspan key={i} x={x} y={label.y + i * row + 12}>{line}</tspan>)}
          </text>
        </g>;
      })}
    </svg>
  </div>;
}

export function Pies({ visual }: { visual: Pies }) {
  const [ref, width] = useWidth();
  const columns = width >= 600 ? Math.min(2, visual.charts.length) : 1;
  const one = Math.floor((width - (columns - 1) * 16) / columns);
  return <div ref={ref} className={css.pies} style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
    {width > 0 && visual.charts.map(chart => <Pie key={chart.title} {...chart} width={one} />)}
  </div>;
}
