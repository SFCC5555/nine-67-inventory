// Demand estimate per product: a seasonless daily level from recent in-stock days, times the category's season.

import { addDays } from "@/lib/dates";
import type { Seasonality } from "./seasonality";

/** Days of history for the level. Season is removed first, so 8 weeks give a steady average that still reacts. */
export const RECENT_DAYS = 56;
/** If the product was out of stock the whole recent window, look this far back instead. */
export const FALLBACK_DAYS = 120;
/** Weeks used to measure how much demand swings from week to week. */
export const VARIABILITY_WEEKS = 8;

export type DemandInput = {
  /** History days, oldest first; every array below is aligned with it. The last one is yesterday. */
  dates: string[];
  unitsSold: number[];
  /** From rebuildClosingStock + endedInStock: false where the product ran out that day. */
  inStock: boolean[];
  season: Seasonality;
};

export type DemandEstimate = {
  /** Units per day on an average-season day. */
  level: number;
  /** Standard deviation of weekly units (seasonless), for safety stock. */
  weeklyStdDev: number;
  /** Which window the level came from, so the UI can warn when it's thin. */
  basis: "recent" | "extended" | "none";
  /** In-stock days the level is based on. */
  daysUsed: number;
};

export function estimateDemand({ dates, unitsSold, inStock, season }: DemandInput): DemandEstimate {
  const last = dates.length - 1;

  // Level: average of sales ÷ season over days that ended in stock (sold-out days understate demand).
  const levelOver = (window: number) => {
    let sum = 0;
    let used = 0;
    for (let i = Math.max(0, last - window + 1); i <= last; i++) {
      if (!inStock[i]) continue;
      sum += unitsSold[i] / season.at(dates[i]);
      used++;
    }
    return { level: used > 0 ? sum / used : 0, used };
  };
  let basis: DemandEstimate["basis"] = "recent";
  let { level, used } = levelOver(RECENT_DAYS);
  if (used === 0) {
    basis = "extended";
    ({ level, used } = levelOver(FALLBACK_DAYS));
  }
  if (used === 0) basis = "none";

  return { level, weeklyStdDev: weeklyStdDev(dates, unitsSold, inStock, season, level), basis, daysUsed: used };
}

/**
 * Week-to-week swing of seasonless units over the last full weeks without stock-outs.
 * Weekly (not daily) because retailers order once a week: daily numbers would look wildly noisy.
 * With fewer than 3 clean weeks, assume random (Poisson-like) demand: variance = mean.
 */
function weeklyStdDev(dates: string[], units: number[], inStock: boolean[], season: Seasonality, level: number) {
  const weeks: number[] = [];
  for (let w = 0; w < VARIABILITY_WEEKS; w++) {
    const end = dates.length - 1 - w * 7;
    const start = end - 6;
    if (start < 0) break;
    let total = 0;
    let clean = true;
    for (let i = start; i <= end; i++) {
      if (!inStock[i]) clean = false;
      total += units[i] / season.at(dates[i]);
    }
    if (clean) weeks.push(total);
  }
  if (weeks.length < 3) return Math.sqrt(level * 7);
  const mean = weeks.reduce((s, v) => s + v, 0) / weeks.length;
  const variance = weeks.reduce((s, v) => s + (v - mean) ** 2, 0) / (weeks.length - 1);
  return Math.sqrt(variance);
}

/** Expected units for each of the next `days` days starting on `from` (seasonal). */
export function dailyForecast(estimate: DemandEstimate, season: Seasonality, from: string, days: number): number[] {
  return Array.from({ length: days }, (_, i) => estimate.level * season.at(addDays(from, i)));
}
