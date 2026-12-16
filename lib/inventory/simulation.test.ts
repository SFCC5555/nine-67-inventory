import { describe, expect, it } from "vitest";
import { estimateDemand } from "./demand";
import { expectedArrival } from "./projection";
import type { SupplierTerms } from "./reorder";
import { roi } from "./roi";
import { loadSample } from "./sample-fixture";
import { LOOKAHEAD_DAYS, SIMULATION_DAYS, simulateApp, simulateSpreadsheet, type SimulationInput, type SimulationResult } from "./simulation";

const primary: SupplierTerms = {
  supplierCode: "P", supplierName: "P", unitCost: 10, moq: 1, casePack: 1, isPrimary: true,
  quotedLeadTimeDays: 10, avgActualLeadTimeDays: 20, receivedOrders: 5,
};
// Tuesday 2026-12-15; 10 units a day; 150 in stock.
const base: SimulationInput = {
  businessDate: "2026-12-15", onHand: 150, demand: new Array(SIMULATION_DAYS + LOOKAHEAD_DAYS).fill(10),
  recentSales: new Array(28).fill(10), arrivals: [], unitPrice: 25, suppliers: [primary], weeklyStdDev: 0,
  serviceLevel: 0.95, reviewDays: 30,
};

describe("simulateSpreadsheet", () => {
  it("reorders on Mondays trusting the quoted lead time, so the real delay causes lost sales", () => {
    // Monday Dec 21: 90 left < 10 × (10 quoted + 14 buffer) → orders 560, which really takes 20 days (Jan 10).
    // Stock runs out Dec 30 → 11 days × 10 lost.
    const result = simulateSpreadsheet(base);
    expect(result.lostUnits).toBe(110);
    expect(result.lostMargin).toBe(1650);
  });
});

describe("simulateApp", () => {
  it("orders today with the real lead time: loses only the unavoidable days", () => {
    // 15 days of stock but the supplier really takes 20: even ordering today, 5 days × 10 are lost (vs 110).
    expect(simulateApp(base).lostUnits).toBe(50);
    expect(simulateApp({ ...base, onHand: 300 }).lostUnits).toBe(0);
  });
});

describe("roi", () => {
  it("adds margin, carrying cost and planner time, minus the app's cost", () => {
    const result = roi({ marginProtectedPerYear: 40_000, carryingCostAvoidedPerYear: 100_000, plannerHoursSavedPerWeek: 10, plannerHourlyCost: 45, appCostPerYear: 30_000 });
    // 10 h × $45 × 52 weeks = $23,400.
    expect(result).toMatchObject({ hoursSavedPerYear: 23_400, benefit: 163_400, net: 133_400 });
    expect(result.roi).toBeCloseTo(4.447, 3);
    expect(result.paybackMonths).toBeCloseTo(2.2, 1);
  });
});

describe("on the sample data's true demand (next 90 days)", () => {
  const sample = loadSample();
  const date = sample.data.businessDate;
  const app: SimulationResult[] = [];
  const spreadsheet: SimulationResult[] = [];
  for (const p of sample.products) {
    const estimate = estimateDemand({ dates: sample.dates, unitsSold: p.unitsSold, inStock: p.inStock, season: p.season });
    const input: SimulationInput = {
      businessDate: date, onHand: sample.data.inventory.onHand.get(p.product.sku)!,
      // The hidden truth, not our forecast: the app has to win on what really happens.
      demand: sample.trueDailyDemand(p.product.sku, SIMULATION_DAYS + LOOKAHEAD_DAYS),
      recentSales: p.unitsSold.slice(-28), unitPrice: p.product.unitPrice,
      arrivals: (sample.openLines.get(p.product.sku) ?? []).map((l) => ({ date: expectedArrival(l, date).date, qty: l.qty })),
      suppliers: sample.supplierTerms(p.product.sku), weeklyStdDev: estimate.weeklyStdDev, serviceLevel: 0.95, reviewDays: 30,
    };
    app.push(simulateApp(input));
    spreadsheet.push(simulateSpreadsheet(input));
  }
  const sum = (rows: SimulationResult[], key: keyof SimulationResult) => rows.reduce((s, r) => s + r[key], 0);

  // Measured on 2026-12-16: lost margin $247k vs $257k; average stock value $6.15M vs $6.58M (−6.6%).
  it("loses less margin with less stock than the spreadsheet", { timeout: 30_000 }, () => {
    expect(sum(app, "lostMargin")).toBeLessThan(sum(spreadsheet, "lostMargin"));
    expect(sum(app, "avgInventoryValue")).toBeLessThan(sum(spreadsheet, "avgInventoryValue") * 0.97);
  });
});
