// Seasonality per category: how busy each time of the year is compared with the yearly average.
// Measured on the whole category (many products together), which is stable; a single product's year is mostly noise.

import { daysBetween } from "@/lib/dates";

/** Days averaged around each date to smooth out weekdays and weekly retail orders. */
export const SMOOTHING_DAYS = 28;

export type Seasonality = {
  /** Index for any date: 1 = average day, 1.5 = 50% busier. Uses the same day of last year. */
  at: (date: string) => number;
};

/**
 * Builds the index from a category's total units per day over one year of history (oldest first).
 * The year wraps around, so a date after the history uses the same calendar day a year earlier.
 */
export function categorySeasonality(historyStart: string, dailyUnits: number[]): Seasonality {
  const days = dailyUnits.length;
  if (days < 364) throw new Error("seasonality needs one year of history");

  const half = Math.floor(SMOOTHING_DAYS / 2);
  const smoothed = dailyUnits.map((_, i) => {
    let sum = 0;
    for (let k = -half; k < SMOOTHING_DAYS - half; k++) sum += dailyUnits[(((i + k) % days) + days) % days];
    return sum / SMOOTHING_DAYS;
  });
  const yearlyMean = smoothed.reduce((s, v) => s + v, 0) / days;

  // A category with no sales has no shape: every day is average.
  const index = smoothed.map((v) => (yearlyMean > 0 ? v / yearlyMean : 1));
  return {
    at: (date) => index[((daysBetween(historyStart, date) % days) + days) % days],
  };
}
