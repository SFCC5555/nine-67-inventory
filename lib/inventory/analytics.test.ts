import { describe, expect, it } from "vitest";
import { analyzeInventory } from "./analyze";
import { analyzeValue } from "./analytics";
import { valueRoi, type RoiBasis } from "./roi";
import { sampleAsInventoryData } from "./sample-inventory-data";

describe("valueRoi", () => {
  const value: RoiBasis = {
    backtest: { summary: { preventableMargin: 500_000 } },
    projection: { days: 90, app: { lostMargin: 10_000, avgInventoryValue: 900_000 }, spreadsheet: { lostMargin: 20_000, avgInventoryValue: 1_000_000 } },
  };
  const assumptions = { carryingCostRate: 0.25, plannerHoursPerWeek: 10, plannerHourlyCost: 45, appCostPerYear: 30_000 };

  it("annualizes the 90-day projection and adds carrying cost and planner time", () => {
    const r = valueRoi(value, assumptions);
    expect(r.marginProtectedPerYear).toBeCloseTo(10_000 * (365 / 90), 6);
    expect(r.stockReduced).toBe(100_000);
    expect(r.carryingCostAvoidedPerYear).toBe(25_000);
    expect(r.headline.benefit).toBeCloseTo(40_555.56 + 25_000 + 23_400, 1);
  });

  it("uses last year's preventable margin as the upside, and never counts a loss as a gain", () => {
    expect(valueRoi(value, assumptions).upside.benefit).toBe(500_000 + 25_000 + 23_400);
    const worse = { ...value, projection: { ...value.projection, app: { lostMargin: 30_000, avgInventoryValue: 1_100_000 } } };
    expect(valueRoi(worse, assumptions)).toMatchObject({ marginProtectedPerYear: 0, stockReduced: 0 });
  });
});

describe("analyzeValue on the sample data", () => {
  const data = sampleAsInventoryData();
  const value = analyzeValue(data, analyzeInventory(data));

  it("finds last year's stock-outs, warns ahead of most, and ranks them by margin lost", { timeout: 30_000 }, () => {
    const s = value.backtest.summary;
    expect(s.stockouts).toBeGreaterThan(50);
    expect(s.warned / s.stockouts).toBeGreaterThan(0.7);
    expect(s.preventableMargin).toBeLessThan(s.lostMargin);
    expect(value.backtest.episodes.every((e) => e.start >= value.backtest.from)).toBe(true);
    expect(value.backtest.episodes[0].lostMargin).toBeGreaterThanOrEqual(value.backtest.episodes[1].lostMargin);
  });

  it("ties up less cash than the spreadsheet process over the next 90 days", () => {
    const { app, spreadsheet } = value.projection;
    expect(app.avgInventoryValue).toBeLessThan(spreadsheet.avgInventoryValue);
    expect(app.lostMargin).toBeLessThanOrEqual(spreadsheet.lostMargin);
  });

  it("is plain JSON, so it can be stored and read back unchanged", () => {
    expect(JSON.parse(JSON.stringify(value))).toEqual(value);
  });
});
