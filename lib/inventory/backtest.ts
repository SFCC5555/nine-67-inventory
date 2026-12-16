// Backtest: replay the last year. For every real stock-out, when would the app have warned, and was that early
// enough to prevent it? Uses only what was known on each past day (stock, sales so far, POs open at the time).

import { addDays, daysBetween } from "@/lib/dates";
import { dailyForecast, estimateDemand, RECENT_DAYS } from "./demand";
import { expectedArrival, projectStock } from "./projection";
import type { Seasonality } from "./seasonality";

/** How far back before a stock-out we look for the first warning. */
export const MAX_WARNING_DAYS = 120;
/** A predicted stock-out counts as a warning for a real one if it's predicted up to this many days late. */
export const WARNING_TOLERANCE_DAYS = 7;

export type PastPoLine = {
  poNumber: string;
  supplierCode: string;
  orderedAt: string;
  expectedAt: string;
  receivedAt: string | null;
  qty: number;
  supplierAvgDelayDays: number | null;
};

export type BacktestInput = {
  dates: string[];
  unitsSold: number[];
  /** From rebuildClosingStock. */
  closing: number[];
  inStock: boolean[];
  season: Seasonality;
  poLines: PastPoLine[];
  unitPrice: number;
  unitCost: number;
  /** Fastest supplier's lead time: a warning at least this early could have prevented the stock-out. */
  fastestLeadTimeDays: number;
};

export type StockoutEpisode = {
  start: string;
  days: number;
  /** Estimated demand not served (sales on those days were capped by stock). */
  lostUnits: number;
  lostMargin: number;
  /** First day the app would have shown this stock-out coming; null if it wouldn't have. */
  firstWarning: string | null;
  warningDays: number;
  preventable: boolean;
};

export function backtestProduct(input: BacktestInput): StockoutEpisode[] {
  const { dates, closing } = input;
  const margin = Math.max(0, input.unitPrice - input.unitCost);
  const episodes: StockoutEpisode[] = [];

  // Stock-outs: runs of days that ended with zero stock. Skip the first weeks (no history to estimate from).
  for (let i = RECENT_DAYS; i < dates.length; i++) {
    if (closing[i] > 0 || closing[i - 1] === 0) continue;
    let end = i;
    while (end + 1 < dates.length && closing[end + 1] === 0) end++;

    const before = estimate(input, i);
    const expected = dailyForecast(before, input.season, dates[i], end - i + 1);
    const lostUnits = expected.reduce((s, units, k) => s + Math.max(0, units - input.unitsSold[i + k]), 0);
    const firstWarning = findFirstWarning(input, i);
    const warningDays = firstWarning ? daysBetween(firstWarning, dates[i]) : 0;
    episodes.push({
      start: dates[i],
      days: end - i + 1,
      lostUnits,
      lostMargin: lostUnits * margin,
      firstWarning,
      warningDays,
      preventable: warningDays >= input.fastestLeadTimeDays,
    });
    i = end;
  }
  return episodes;
}

/** Demand estimate as it would have been computed on day `t` (history up to the day before). */
function estimate(input: BacktestInput, t: number) {
  return estimateDemand({
    dates: input.dates.slice(0, t),
    unitsSold: input.unitsSold.slice(0, t),
    inStock: input.inStock.slice(0, t),
    season: input.season,
  });
}

/**
 * Walks back from the stock-out day by day while the app, on that morning, would have predicted a stock-out by
 * then (counting the POs really open at the time). The earliest day of that unbroken run is the first warning.
 * Unbroken matters: a projection that ignores future orders "predicts" stock-outs the planner later prevented.
 */
function findFirstWarning(input: BacktestInput, start: number): string | null {
  const { dates } = input;
  const latestAccepted = addDays(dates[start], WARNING_TOLERANCE_DAYS);
  let firstWarning: string | null = null;
  for (let t = start; t >= Math.max(RECENT_DAYS, start - MAX_WARNING_DAYS); t--) {
    const today = dates[t];
    // POs open that morning: ordered before and not yet received.
    const arrivals = input.poLines
      .filter((l) => l.orderedAt < today && (l.receivedAt === null || l.receivedAt >= today))
      .map((l) => ({ date: expectedArrival(l, today).date, qty: l.qty }));
    const horizon = start - t + WARNING_TOLERANCE_DAYS + 1;
    const forecast = dailyForecast(estimate(input, t), input.season, today, horizon);
    const predicted = projectStock(input.closing[t - 1], today, forecast, arrivals).stockoutDate;
    if (predicted === null || predicted > latestAccepted) break;
    firstWarning = today;
  }
  return firstWarning;
}

export function backtestSummary(episodes: StockoutEpisode[]) {
  const warned = episodes.filter((e) => e.firstWarning !== null);
  const preventable = episodes.filter((e) => e.preventable);
  return {
    stockouts: episodes.length,
    stockoutDays: episodes.reduce((s, e) => s + e.days, 0),
    lostMargin: episodes.reduce((s, e) => s + e.lostMargin, 0),
    warned: warned.length,
    avgWarningDays: warned.length ? warned.reduce((s, e) => s + e.warningDays, 0) / warned.length : 0,
    preventable: preventable.length,
    preventableMargin: preventable.reduce((s, e) => s + e.lostMargin, 0),
    preventableDays: preventable.reduce((s, e) => s + e.days, 0),
  };
}
