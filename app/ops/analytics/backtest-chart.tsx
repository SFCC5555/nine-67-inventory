// Last year's stock-outs by month: margin lost, split into what the app would have warned about early enough
// to prevent (steel) and the rest (grey). Server-rendered SVG, same approach as the product charts.
import { formatUsd } from "@/lib/format";
import type { BacktestRow } from "@/lib/inventory/analytics";

const W = 600;
const H = 200;
const PAD = { top: 12, right: 8, bottom: 28, left: 52 };

export function BacktestChart({ episodes, from, to }: { episodes: BacktestRow[]; from: string; to: string }) {
  // Twelve months ending with the business date's month.
  const months: string[] = [];
  for (let d = new Date(`${from.slice(0, 7)}-01T00:00:00Z`); d.toISOString().slice(0, 7) <= to.slice(0, 7); d.setUTCMonth(d.getUTCMonth() + 1)) {
    months.push(d.toISOString().slice(0, 7));
  }
  const byMonth = months.map((m) => {
    const rows = episodes.filter((e) => e.start.startsWith(m));
    const preventable = rows.filter((e) => e.preventable).reduce((s, e) => s + e.lostMargin, 0);
    return { month: m, preventable, other: rows.reduce((s, e) => s + e.lostMargin, 0) - preventable };
  });
  const max = Math.max(1, ...byMonth.map((m) => m.preventable + m.other));
  const slot = (W - PAD.left - PAD.right) / byMonth.length;
  const y = (v: number) => PAD.top + (1 - v / max) * (H - PAD.top - PAD.bottom);
  const label = (m: string) => new Date(`${m}-01T00:00:00Z`).toLocaleDateString("en-US", { month: "short", timeZone: "UTC" });
  const worst = byMonth.reduce((a, b) => (b.preventable + b.other > a.preventable + a.other ? b : a));
  const summary = `Margin lost to stock-outs by month; worst month ${label(worst.month)} with ${formatUsd(worst.preventable + worst.other, { compact: true })}.`;

  return (
    <figure className="flex flex-col gap-2">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={summary} className="h-auto w-full">
        <line x1={PAD.left} x2={W - PAD.right} y1={y(0)} y2={y(0)} className="stroke-line" />
        <text x={PAD.left - 6} y={y(0)} textAnchor="end" dominantBaseline="middle" className="fill-muted text-[11px]">
          $0
        </text>
        <text x={PAD.left - 6} y={y(max)} textAnchor="end" dominantBaseline="middle" className="fill-muted text-[11px]">
          {formatUsd(max, { compact: true })}
        </text>
        {byMonth.map((m, i) => {
          const x = PAD.left + i * slot + slot * 0.18;
          const w = slot * 0.64;
          return (
            <g key={m.month}>
              <title>{`${label(m.month)}: ${formatUsd(m.preventable + m.other, { compact: true })} lost, ${formatUsd(m.preventable, { compact: true })} preventable`}</title>
              <rect x={x} y={y(m.preventable)} width={w} height={Math.max(0, y(0) - y(m.preventable))} rx={1.5} className="fill-steel" />
              <rect x={x} y={y(m.preventable + m.other)} width={w} height={Math.max(0, y(m.preventable) - y(m.preventable + m.other))} rx={1.5} className="fill-line" />
              {i % 2 === 0 && (
                <text x={x + w / 2} y={H - 8} textAnchor="middle" className="fill-muted text-[11px]">
                  {label(m.month)}
                </text>
              )}
            </g>
          );
        })}
      </svg>
      <figcaption className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm bg-steel" /> Warned early enough to prevent
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm bg-line" /> Too late or not seen
        </span>
      </figcaption>
    </figure>
  );
}
