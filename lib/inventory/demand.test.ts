import { describe, expect, it } from "vitest";
import { addDays, daysEndingOn } from "@/lib/dates";
import { dailyForecast, estimateDemand, RECENT_DAYS } from "./demand";
import { loadSample } from "./sample-fixture";
import { categorySeasonality, type Seasonality } from "./seasonality";
import { endedInStock, rebuildClosingStock } from "./stock-history";

const flat: Seasonality = { at: () => 1 };

describe("rebuildClosingStock", () => {
  it("walks back from today's stock: yesterday = today + sales − receipts", () => {
    // Day 1: sold 3. Day 2: received 10, sold 4. Day 3: sold 2, 6 left.
    expect(rebuildClosingStock(6, [3, 4, 2], [0, 10, 0])).toEqual([2, 8, 6]);
  });

  it("marks days that ended with zero stock as censored", () => {
    expect(endedInStock([2, 0, 5])).toEqual([true, false, true]);
  });
});

describe("categorySeasonality", () => {
  it("gives 1 on a flat year and follows a busy period", () => {
    const start = "2025-01-01";
    expect(categorySeasonality(start, new Array(365).fill(10)).at("2025-06-01")).toBeCloseTo(1);

    // Twice the sales during 60 days in the middle of the year.
    const units = Array.from({ length: 365 }, (_, i) => (i >= 150 && i < 210 ? 20 : 10));
    const season = categorySeasonality(start, units);
    expect(season.at(addDays(start, 180))).toBeGreaterThan(1.5);
    expect(season.at(addDays(start, 20))).toBeLessThan(1);
    // A date one year after the history uses the same calendar day.
    expect(season.at(addDays(start, 365 + 180))).toBe(season.at(addDays(start, 180)));
  });
});

describe("estimateDemand", () => {
  const dates = daysEndingOn("2026-12-14", 120);

  it("averages only days that ended in stock", () => {
    // 10 a day, but the last 14 days it ran out after selling 2: those days don't count.
    const unitsSold = dates.map((_, i) => (i >= 106 ? 2 : 10));
    const inStock = dates.map((_, i) => i < 106);
    const estimate = estimateDemand({ dates, unitsSold, inStock, season: flat });
    expect(estimate.level).toBe(10);
    expect(estimate).toMatchObject({ basis: "recent", daysUsed: RECENT_DAYS - 14 });
  });

  it("removes the season: busy days sold more, but the level is the same", () => {
    const season: Seasonality = { at: (d) => (d >= "2026-12-01" ? 2 : 1) };
    const unitsSold = dates.map((d) => (d >= "2026-12-01" ? 20 : 10));
    const estimate = estimateDemand({ dates, unitsSold, inStock: dates.map(() => true), season });
    expect(estimate.level).toBe(10);
    expect(dailyForecast(estimate, season, "2026-12-15", 2)).toEqual([20, 20]);
  });

  it("looks further back when it was out of stock the whole recent window, and says so", () => {
    const inStock = dates.map((_, i) => i < 40);
    const estimate = estimateDemand({ dates, unitsSold: dates.map(() => 5), inStock, season: flat });
    expect(estimate).toMatchObject({ level: 5, basis: "extended" });
    const never = estimateDemand({ dates, unitsSold: dates.map(() => 0), inStock: dates.map(() => false), season: flat });
    expect(never).toMatchObject({ level: 0, basis: "none" });
  });

  it("measures weekly swings, and assumes random demand when there are too few clean weeks", () => {
    const steady = estimateDemand({ dates, unitsSold: dates.map(() => 10), inStock: dates.map(() => true), season: flat });
    expect(steady.weeklyStdDev).toBe(0);
    const inStock = dates.map((_, i) => i % 7 !== 0); // a stock-out every week
    const thin = estimateDemand({ dates, unitsSold: dates.map(() => 10), inStock, season: flat });
    expect(thin.weeklyStdDev).toBeCloseTo(Math.sqrt(70));
  });
});

describe("forecast against the hidden truth of the sample data", () => {
  const sample = loadSample();

  // Weighted error: total units missed ÷ total true units, across all 200 products.
  function errors(horizon: number) {
    let missed = 0;
    let missedSpreadsheet = 0;
    let forecastTotal = 0;
    let truthTotal = 0;
    for (const p of sample.products) {
      const estimate = estimateDemand({ dates: sample.dates, unitsSold: p.unitsSold, inStock: p.inStock, season: p.season });
      const forecast = dailyForecast(estimate, p.season, sample.data.businessDate, horizon).reduce((s, v) => s + v, 0);
      // The client's spreadsheet: last 4 weeks of sales, no season, stock-outs included.
      const spreadsheet = (p.unitsSold.slice(-28).reduce((s, v) => s + v, 0) / 28) * horizon;
      const truth = sample.trueDemand(p.product.sku, horizon);
      missed += Math.abs(forecast - truth);
      missedSpreadsheet += Math.abs(spreadsheet - truth);
      forecastTotal += forecast;
      truthTotal += truth;
    }
    return { error: missed / truthTotal, spreadsheet: missedSpreadsheet / truthTotal, bias: forecastTotal / truthTotal - 1 };
  }

  // Measured on 2026-12-16: 28 days 8.2% (spreadsheet 15.4%), 90 days 8.1% (spreadsheet 26.8%), bias within 2%.
  it.each([28, 90])("next %i days: under 10%% error, unbiased, and better than the spreadsheet", (horizon) => {
    const { error, spreadsheet, bias } = errors(horizon);
    expect(error).toBeLessThan(0.1);
    expect(Math.abs(bias)).toBeLessThan(0.03);
    expect(error).toBeLessThan(spreadsheet * 0.6);
  });
});
