// Projected closing stock as a small server-rendered SVG: no chart library, nothing sent to the browser but markup.
import { formatDay } from "@/lib/dates";
import { formatCount } from "@/lib/format";

const W = 600;
const H = 220;
const PAD = { top: 12, right: 12, bottom: 28, left: 44 };

export function StockChart({ days, safetyStock }: { days: { date: string; closing: number; lost: number }[]; safetyStock: number }) {
  if (days.length === 0) return <p className="text-sm text-muted">No forecast available.</p>;

  const max = Math.max(1, safetyStock, ...days.map((d) => d.closing)) * 1.1;
  const x = (i: number) => PAD.left + (i / Math.max(1, days.length - 1)) * (W - PAD.left - PAD.right);
  const y = (v: number) => PAD.top + (1 - v / max) * (H - PAD.top - PAD.bottom);
  const line = days.map((d, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${y(d.closing).toFixed(1)}`).join(" ");
  const area = `${line} L${x(days.length - 1).toFixed(1)},${y(0)} L${x(0).toFixed(1)},${y(0)} Z`;
  const firstOut = days.findIndex((d) => d.lost > 0.5);
  const ticks = [0, Math.floor((days.length - 1) / 2), days.length - 1];
  const last = days[days.length - 1];

  const summary =
    firstOut >= 0
      ? `Stock falls from ${formatCount(days[0].closing)} to zero on ${formatDay(days[firstOut].date, { year: false })}.`
      : `Stock goes from ${formatCount(days[0].closing)} to ${formatCount(last.closing)} by ${formatDay(last.date, { year: false })}.`;

  return (
    <figure className="flex flex-col gap-2">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={summary} className="h-auto w-full">
        {/* Grid: zero line and max label */}
        <line x1={PAD.left} x2={W - PAD.right} y1={y(0)} y2={y(0)} className="stroke-line" />
        <text x={PAD.left - 6} y={y(0)} textAnchor="end" dominantBaseline="middle" className="fill-muted text-[11px]">
          0
        </text>
        <text x={PAD.left - 6} y={y(max / 1.1)} textAnchor="end" dominantBaseline="middle" className="fill-muted text-[11px]">
          {formatCount(max / 1.1)}
        </text>

        <path d={area} className="fill-steel/10" />
        <path d={line} fill="none" strokeWidth={2} className="stroke-steel" />

        {safetyStock > 0 && (
          <>
            <line x1={PAD.left} x2={W - PAD.right} y1={y(safetyStock)} y2={y(safetyStock)} strokeDasharray="4 4" className="stroke-excess" />
            <text x={W - PAD.right} y={y(safetyStock) - 4} textAnchor="end" className="fill-excess text-[11px]">
              Safety stock {formatCount(safetyStock)}
            </text>
          </>
        )}

        {firstOut >= 0 && (
          <>
            <line x1={x(firstOut)} x2={x(firstOut)} y1={PAD.top} y2={y(0)} className="stroke-stockout" strokeWidth={1.5} />
            <text x={x(firstOut) + 4} y={PAD.top + 10} className="fill-stockout text-[11px] font-semibold">
              Runs out {formatDay(days[firstOut].date, { year: false })}
            </text>
          </>
        )}

        {ticks.map((i) => (
          <text key={i} x={x(i)} y={H - 8} textAnchor={i === 0 ? "start" : i === days.length - 1 ? "end" : "middle"} className="fill-muted text-[11px]">
            {formatDay(days[i].date, { year: false })}
          </text>
        ))}
      </svg>
      <figcaption className="sr-only">{summary}</figcaption>
    </figure>
  );
}
