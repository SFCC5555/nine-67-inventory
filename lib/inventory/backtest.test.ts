import { describe, expect, it } from "vitest";
import { daysEndingOn } from "@/lib/dates";
import { backtestProduct, backtestSummary, type BacktestInput } from "./backtest";
import { expectedLeadTime } from "./reorder";
import { loadSample } from "./sample-fixture";
import type { Seasonality } from "./seasonality";

const flat: Seasonality = { at: () => 1 };

describe("backtestProduct", () => {
  // 120 days selling 10 a day from 1,000 units with no POs: it runs out on day 100 and stays out.
  const dates = daysEndingOn("2026-12-14", 120);
  const unitsSold = dates.map((_, i) => (i < 100 ? 10 : 0));
  const closing = dates.map((_, i) => Math.max(0, 1000 - 10 * (i + 1)));
  const input: BacktestInput = {
    dates, unitsSold, closing, inStock: closing.map((c) => c > 0), season: flat, poLines: [],
    unitPrice: 25, unitCost: 10, fastestLeadTimeDays: 14,
  };

  it("finds the stock-out and estimates what it cost", () => {
    const [episode] = backtestProduct(input);
    // Closing stock hits zero on day 99 (the last 10 units sell that day), out for 21 days.
    expect(episode).toMatchObject({ start: dates[99], days: 21 });
    // Day 99 sold its 10; the next 20 days lost 10 each → 200 units × $15.
    expect(episode.lostUnits).toBeCloseTo(200);
    expect(episode.lostMargin).toBeCloseTo(3000);
  });

  it("would have warned well ahead with no POs coming, early enough to prevent it", () => {
    const [episode] = backtestProduct(input);
    expect(episode.warningDays).toBeGreaterThanOrEqual(14);
    expect(episode.preventable).toBe(true);
  });

  it("doesn't count the warning while a PO due in time was expected to cover it", () => {
    // A PO expected on day 95 that never arrived: before that, the app expected no stock-out.
    const poLines = [{ poNumber: "PO-1", supplierCode: "S", orderedAt: dates[60], expectedAt: dates[95], receivedAt: null, qty: 2000, supplierAvgDelayDays: 30 }];
    const [episode] = backtestProduct({ ...input, poLines });
    expect(episode.warningDays).toBeLessThan(10);
    expect(episode.preventable).toBe(false);
  });
});

describe("on the sample data's last 12 months", () => {
  const sample = loadSample();
  const episodes = sample.products.flatMap((p) => {
    const suppliers = sample.supplierTerms(p.product.sku);
    const primary = suppliers.find((s) => s.isPrimary) ?? suppliers[0];
    return backtestProduct({
      dates: sample.dates, unitsSold: p.unitsSold, closing: p.closing, inStock: p.inStock, season: p.season,
      poLines: sample.poLines(p.product.sku), unitPrice: p.product.unitPrice, unitCost: primary.unitCost,
      fastestLeadTimeDays: Math.min(...suppliers.map((s) => expectedLeadTime(s).days)),
    });
  });
  const summary = backtestSummary(episodes);

  // Measured on 2026-12-16: 128 stock-outs, 104 warned (33 days ahead on average), 40 preventable.
  it("warns ahead of most stock-outs, but not all of them are preventable", () => {
    expect(summary.stockouts).toBeGreaterThan(50);
    expect(summary.warned / summary.stockouts).toBeGreaterThan(0.7);
    expect(summary.avgWarningDays).toBeGreaterThan(14);
    expect(summary.preventable).toBeLessThan(summary.warned);
    expect(summary.preventableMargin).toBeLessThan(summary.lostMargin);
  });
});
