// Units sold and revenue over the last N days of history (dailyUnits ends the day before the business date).
// Shared by the Products "Best-selling" sort and the agent's ranking tool, so both show the same figures.

export const SALES_WINDOW_DAYS = 90;

export function salesTotals(dailyUnits: number[], unitPrice: number, days = SALES_WINDOW_DAYS) {
  const units = dailyUnits.slice(-days).reduce((s, u) => s + u, 0);
  return { units, revenue: units * unitPrice };
}
