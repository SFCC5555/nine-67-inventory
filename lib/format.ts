// Number formatting for the UI. Always en-US and USD: the business reports in dollars.

const usdFull = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const usdCompact = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  notation: "compact",
  maximumFractionDigits: 1,
});
const usdCents = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2 });
const count = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });

/** "$385,500"; with compact: "$385.5K" (for KPI tiles and tight rows). */
export function formatUsd(value: number, { compact = false }: { compact?: boolean } = {}): string {
  return (compact ? usdCompact : usdFull).format(value);
}

/** "$8.44": unit prices and costs, where cents matter. */
export function formatUnitPrice(value: number): string {
  return usdCents.format(value);
}

/** "1,240" — units, days, counts. */
export function formatCount(value: number): string {
  return count.format(value);
}

/** "1 day" / "12 days". */
export function formatDays(days: number): string {
  return `${formatCount(days)} ${Math.abs(days) === 1 ? "day" : "days"}`;
}

/** "62%" from 0.62. */
export function formatPercent(ratio: number): string {
  return `${Math.round(ratio * 100)}%`;
}
