// Weekly units sold over the last year, as a small server-rendered SVG bar chart (same approach as StockChart).
import { formatDay } from "@/lib/dates";
import { formatCount } from "@/lib/format";

const W = 600;
const H = 200;
const PAD = { top: 12, right: 8, bottom: 28, left: 44 };

export function SalesChart({ weeks }: { weeks: { weekStart: string; units: number }[] }) {
  if (weeks.length === 0) return <p className="text-sm text-muted">No sales history.</p>;

  const max = Math.max(1, ...weeks.map((w) => w.units));
  const total = weeks.reduce((s, w) => s + w.units, 0);
  const slot = (W - PAD.left - PAD.right) / weeks.length;
  const y = (v: number) => PAD.top + (1 - v / max) * (H - PAD.top - PAD.bottom);
  const best = weeks.reduce((a, b) => (b.units > a.units ? b : a));
  // A label at the first week of every other month keeps the axis readable on a phone.
  const monthTicks = weeks
    .map((w, i) => ({ i, month: w.weekStart.slice(0, 7) }))
    .filter((t, k, all) => k === 0 || t.month !== all[k - 1].month)
    .filter((_, k) => k % 2 === 0);

  const summary = `${formatCount(total)} units sold in the last ${weeks.length} weeks; best week ${formatDay(best.weekStart, { year: false })} with ${formatCount(best.units)}.`;

  return (
    <figure className="flex flex-col gap-2">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={summary} className="h-auto w-full">
        <line x1={PAD.left} x2={W - PAD.right} y1={y(0)} y2={y(0)} className="stroke-line" />
        <text x={PAD.left - 6} y={y(0)} textAnchor="end" dominantBaseline="middle" className="fill-muted text-[11px]">
          0
        </text>
        <text x={PAD.left - 6} y={y(max)} textAnchor="end" dominantBaseline="middle" className="fill-muted text-[11px]">
          {formatCount(max)}
        </text>
        {weeks.map((w, i) => (
          <rect
            key={w.weekStart}
            x={PAD.left + i * slot + slot * 0.15}
            y={y(w.units)}
            width={slot * 0.7}
            height={Math.max(0, y(0) - y(w.units))}
            rx={1.5}
            className="fill-steel"
          >
            <title>{`Week of ${formatDay(w.weekStart, { year: false })}: ${formatCount(w.units)} units`}</title>
          </rect>
        ))}
        {monthTicks.map(({ i }) => (
          <text key={i} x={PAD.left + i * slot} y={H - 8} className="fill-muted text-[11px]">
            {new Date(`${weeks[i].weekStart}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", timeZone: "UTC" })}
          </text>
        ))}
      </svg>
      <figcaption className="text-xs text-muted">{summary}</figcaption>
    </figure>
  );
}
