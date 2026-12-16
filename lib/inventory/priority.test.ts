import { describe, expect, it } from "vitest";
import { dailyForecast, estimateDemand } from "./demand";
import { alertTotals, productAlerts, rankAlerts, type Alert, type AlertInput } from "./priority";
import { expectedArrival, projectStock, type OpenPoLine } from "./projection";
import { recommendReorder, type SupplierTerms } from "./reorder";
import { loadSample } from "./sample-fixture";

const TODAY = "2026-12-15";
const supplier: SupplierTerms = {
  supplierCode: "P", supplierName: "P", unitCost: 10, moq: 1, casePack: 1, isPrimary: true,
  quotedLeadTimeDays: 10, avgActualLeadTimeDays: null, receivedOrders: 0,
};

// 10 units a day at $25 (cost $10 → $15 margin), steady demand.
function scenario(onHand: number, openPos: { line: OpenPoLine; date: string }[] = []): AlertInput {
  const forecast = new Array(365).fill(10);
  const arrivals = openPos.map((p) => ({ date: p.date, qty: p.line.qty }));
  const recommendation = recommendReorder({
    businessDate: TODAY, onHand, unitPrice: 25, forecast, weeklyStdDev: 0, arrivals, suppliers: [supplier], serviceLevel: 0.95, reviewDays: 30,
  });
  return {
    businessDate: TODAY, onHand, unitPrice: 25, unitCost: 10, forecast,
    projection: projectStock(onHand, TODAY, forecast, arrivals),
    recommendation,
    openPos: openPos.map((p) => ({ line: p.line, arrival: expectedArrival(p.line, TODAY) })),
    reviewDays: 30, excessDays: 120, carryingCostRate: 0.25,
  };
}

describe("productAlerts", () => {
  it("prices a stock-out as margin lost until a new order could arrive plus one review", () => {
    // 50 units last 5 days; window 10 + 30 = 40 days → 35 days out, 350 units × $15.
    const [alert] = productAlerts(scenario(50));
    expect(alert).toMatchObject({ reason: "stockout", stockoutDate: "2026-12-20", lostUnits: 350, daysOut: 35, usdAtRisk: 5250 });
  });

  it("prices excess stock as a year of carrying cost on what's beyond 120 days", () => {
    // 2,000 units vs 1,200 needed in 120 days → 800 extra × $10 = $8,000 tied up; 25% a year = $2,000.
    const [alert] = productAlerts(scenario(2000));
    expect(alert).toMatchObject({ reason: "excess", excessUnits: 800, excessValue: 8000, usdAtRisk: 2000, coverDays: 200 });
  });

  it("counts only stock on hand as excess, and reports what's on order", () => {
    const line: OpenPoLine = { poNumber: "PO-8", supplierCode: "P", expectedAt: "2027-01-10", qty: 500, supplierAvgDelayDays: null };
    const alerts = productAlerts(scenario(2000, [{ line, date: "2027-01-10" }]));
    expect(alerts.find((a) => a.reason === "excess")).toMatchObject({ excessUnits: 800, onOrderUnits: 500 });
  });

  it("flags a late PO with the margin lost while waiting", () => {
    const line: OpenPoLine = { poNumber: "PO-9", supplierCode: "P", expectedAt: "2026-12-10", qty: 100, supplierAvgDelayDays: 10 };
    const alerts = productAlerts(scenario(30, [{ line, date: "2026-12-20" }]));
    // Expected Dec 10 + 10 days = Dec 20; 30 units run out on Dec 17 → Dec 18 and 19 lost (2 × 10 units).
    expect(alerts.find((a) => a.reason === "late_po")).toMatchObject({ poNumber: "PO-9", daysLate: 5, expectedNow: "2026-12-20", lostUnitsWhileWaiting: 20, usdAtRisk: 300 });
    expect(alerts.find((a) => a.reason === "stockout")).toBeDefined();
  });

  it("raises nothing for a healthy product", () => {
    expect(productAlerts(scenario(600))).toEqual([]);
  });
});

describe("ranking and totals", () => {
  const stockout: Alert = { reason: "stockout", usdAtRisk: 500, stockoutDate: "2026-12-20", lostUnits: 1, daysOut: 1, windowDays: 40 };
  const excess: Alert = { reason: "excess", usdAtRisk: 900, coverDays: 300, excessUnits: 10, excessValue: 3600, onOrderUnits: 0 };
  const late: Alert = { reason: "late_po", usdAtRisk: 500, poNumber: "PO-1", supplierCode: "S", daysLate: 3, expectedNow: "2026-12-20", lostUnitsWhileWaiting: 1 };

  it("ranks by USD, stock-outs first on ties", () => {
    const ranked = rankAlerts([{ alert: late }, { alert: stockout }, { alert: excess }]).map((r) => r.alert.reason);
    expect(ranked).toEqual(["excess", "stockout", "late_po"]);
  });

  it("doesn't add late-PO money twice to the total", () => {
    expect(alertTotals([stockout, excess, late], TODAY)).toEqual({ usdAtRisk: 1400, stockoutsNext30Days: 1, cashInExcess: 3600, latePos: 1 });
  });
});

describe("on the sample data", () => {
  const sample = loadSample();
  const date = sample.data.businessDate;
  const rows = sample.products.flatMap((p) => {
    const estimate = estimateDemand({ dates: sample.dates, unitsSold: p.unitsSold, inStock: p.inStock, season: p.season });
    const forecast = dailyForecast(estimate, p.season, date, 365);
    const openPos = (sample.openLines.get(p.product.sku) ?? []).map((line) => ({ line, arrival: expectedArrival(line, date) }));
    const arrivals = openPos.map((o) => ({ date: o.arrival.date, qty: o.line.qty }));
    const onHand = sample.data.inventory.onHand.get(p.product.sku)!;
    const recommendation = recommendReorder({
      businessDate: date, onHand, unitPrice: p.product.unitPrice, forecast, weeklyStdDev: estimate.weeklyStdDev, arrivals,
      suppliers: sample.supplierTerms(p.product.sku), serviceLevel: 0.95, reviewDays: 30,
    });
    const alerts = productAlerts({
      businessDate: date, onHand, unitPrice: p.product.unitPrice, unitCost: recommendation.chosen.unitCost, forecast,
      projection: projectStock(onHand, date, forecast, arrivals), recommendation, openPos, reviewDays: 30, excessDays: 120, carryingCostRate: 0.25,
    });
    return alerts.map((alert) => ({ sku: p.product.sku, alert }));
  });

  it("finds all three kinds of problem the sample data plants", () => {
    const totals = alertTotals(rows.map((r) => r.alert), date);
    expect(totals.stockoutsNext30Days).toBeGreaterThan(5);
    expect(totals.latePos).toBeGreaterThanOrEqual(4);
    expect(rows.filter((r) => r.alert.reason === "excess").length).toBeGreaterThanOrEqual(15);
    expect(totals.usdAtRisk).toBeGreaterThan(0);
  });

  it("puts the biggest money first", () => {
    const ranked = rankAlerts(rows);
    for (let i = 1; i < ranked.length; i++) expect(ranked[i - 1].alert.usdAtRisk).toBeGreaterThanOrEqual(ranked[i].alert.usdAtRisk);
  });
});
