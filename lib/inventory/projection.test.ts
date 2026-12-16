import { describe, expect, it } from "vitest";
import { dailyForecast, estimateDemand } from "./demand";
import { DEFAULT_LATE_DELAY_DAYS, daysOfCover, expectedArrival, projectStock, type OpenPoLine } from "./projection";
import { loadSample } from "./sample-fixture";

const TODAY = "2026-12-15";
const po = (expectedAt: string, supplierAvgDelayDays: number | null = 5): OpenPoLine => ({
  poNumber: "PO-1", supplierCode: "SUP-01", expectedAt, qty: 100, supplierAvgDelayDays,
});

describe("expectedArrival", () => {
  it("trusts the date of a PO that isn't due yet", () => {
    expect(expectedArrival(po("2026-12-20"), TODAY)).toEqual({ date: "2026-12-20", isLate: false, daysLate: 0 });
  });

  it("pushes an overdue PO by the supplier's usual delay", () => {
    expect(expectedArrival(po("2026-12-12", 10), TODAY)).toEqual({ date: "2026-12-22", isLate: true, daysLate: 3 });
  });

  it("never expects an overdue PO before tomorrow", () => {
    expect(expectedArrival(po("2026-12-01", 4), TODAY).date).toBe("2026-12-16");
  });

  it(`assumes ${DEFAULT_LATE_DELAY_DAYS} days when the supplier was never late before`, () => {
    expect(expectedArrival(po("2026-12-14", null), TODAY).date).toBe("2026-12-21");
  });
});

describe("projectStock", () => {
  it("receives first, then sells, and finds the first day it runs out", () => {
    // 25 in stock, 10 a day; 20 arrive on day 3.
    const projection = projectStock(25, TODAY, [10, 10, 10, 10, 10], [{ date: "2026-12-17", qty: 20 }]);
    expect(projection.days.map((d) => d.closing)).toEqual([15, 5, 15, 5, 0]);
    expect(projection.days[4].lost).toBe(5);
    expect(projection).toMatchObject({ stockoutDate: "2026-12-19", lostUnits: 5 });
  });

  it("reports no stock-out when stock covers the horizon", () => {
    expect(projectStock(100, TODAY, [10, 10], []).stockoutDate).toBeNull();
  });
});

describe("daysOfCover", () => {
  it("follows the forecast day by day, including busier days", () => {
    expect(daysOfCover(25, [10, 10, 10])).toBe(2.5);
    expect(daysOfCover(25, [5, 20, 20])).toBe(2);
  });

  it("caps at the horizon when the stock outlasts it", () => {
    expect(daysOfCover(1000, [1, 1, 1])).toBe(3);
  });
});

describe("on the sample data", () => {
  const sample = loadSample();
  const businessDate = sample.data.businessDate;
  const results = sample.products.map((p) => {
    const estimate = estimateDemand({ dates: sample.dates, unitsSold: p.unitsSold, inStock: p.inStock, season: p.season });
    const forecast = dailyForecast(estimate, p.season, businessDate, 365);
    const lines = sample.openLines.get(p.product.sku) ?? [];
    const arrivals = lines.map((l) => ({ date: expectedArrival(l, businessDate).date, qty: l.qty }));
    const onHand = sample.data.inventory.onHand.get(p.product.sku)!;
    return { p, onHand, projection: projectStock(onHand, businessDate, forecast, arrivals), cover: daysOfCover(onHand, forecast), lines };
  });

  it("flags every product with no stock today as a stock-out today", () => {
    const empty = results.filter((r) => r.onHand === 0 && !r.lines.some((l) => l.expectedAt === businessDate));
    expect(empty.length).toBeGreaterThan(0);
    for (const r of empty) expect(r.projection.stockoutDate).toBe(businessDate);
  });

  it("sees the planted late POs and the slow movers' months of cover", () => {
    const latePos = new Set(results.flatMap((r) => r.lines.filter((l) => expectedArrival(l, businessDate).isLate).map((l) => l.poNumber)));
    expect(latePos.size).toBeGreaterThanOrEqual(4);
    expect(results.filter((r) => r.cover > 120).length).toBeGreaterThanOrEqual(15);
  });
});
