// Sales history shaped for the product chart.
import { addDays } from "@/lib/dates";

/** Daily units → consecutive 7-day totals from `start` (a last partial week is dropped so bars compare evenly). */
export function weeklyTotals(dailyUnits: number[], start: string): { weekStart: string; units: number }[] {
  const weeks = Math.floor(dailyUnits.length / 7);
  return Array.from({ length: weeks }, (_, w) => ({
    weekStart: addDays(start, w * 7),
    units: dailyUnits.slice(w * 7, w * 7 + 7).reduce((sum, u) => sum + u, 0),
  }));
}
