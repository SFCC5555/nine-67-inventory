import { describe, expect, it } from "vitest";
import { dailyForecast, estimateDemand } from "./demand";
import { expectedArrival } from "./projection";
import { recommendReorder, roundToSupplierRules, type ReorderInput, type SupplierTerms } from "./reorder";
import { safetyStock, zForServiceLevel } from "./safety-stock";
import { loadSample } from "./sample-fixture";

describe("safety stock", () => {
  it.each([
    [0.9, 1.2816],
    [0.95, 1.6449],
    [0.99, 2.3263],
  ])("z for %f service level is %f", (level, z) => {
    expect(zForServiceLevel(level)).toBeCloseTo(z, 3);
  });

  it("grows with the square root of the lead time", () => {
    // 4 weeks of lead time: twice one week's buffer, not four times.
    expect(safetyStock(0.95, 100, 28)).toBeCloseTo(2 * safetyStock(0.95, 100, 7));
    expect(safetyStock(0.95, 100, 7)).toBeCloseTo(164.49, 1);
  });
});

describe("roundToSupplierRules", () => {
  it("raises to the minimum order, then rounds up to whole cases", () => {
    expect(roundToSupplierRules(120, 500, 6)).toBe(504); // MOQ 500 → 84 cases of 6
    expect(roundToSupplierRules(733.2, 500, 12)).toBe(744);
    expect(roundToSupplierRules(0, 500, 6)).toBe(0);
  });
});

const TODAY = "2026-12-15";
const terms = (code: string, over: Partial<SupplierTerms>): SupplierTerms => ({
  supplierCode: code, supplierName: code, unitCost: 10, moq: 1, casePack: 1, isPrimary: false,
  quotedLeadTimeDays: 10, avgActualLeadTimeDays: null, receivedOrders: 0, ...over,
});
// 10 units a day, steady (no safety stock), 30-day review.
const input = (over: Partial<ReorderInput>): ReorderInput => ({
  businessDate: TODAY, onHand: 100, unitPrice: 25, forecast: new Array(365).fill(10), weeklyStdDev: 0,
  arrivals: [], suppliers: [], serviceLevel: 0.95, reviewDays: 30, ...over,
});

describe("recommendReorder", () => {
  it("orders from the primary when it arrives before the stock-out, and says by when", () => {
    // 100 units last 10 days (stock-out Dec 25); primary takes 7 days, so order by Dec 18.
    const rec = recommendReorder(input({ suppliers: [terms("P", { isPrimary: true, quotedLeadTimeDays: 7 })] }));
    expect(rec).toMatchObject({ status: "order_later", orderBy: "2026-12-18", why: "primary_in_time", stockoutDate: "2026-12-25", tradeOff: null });
    // Ordered on Dec 18 with 70 left that morning: cover 7 + 30 days = 370 units, minus 70; arrives Dec 25.
    expect(rec.chosen).toMatchObject({ supplierCode: "P", qty: 300, arrivesOn: "2026-12-25", orderCost: 3000 });
  });

  it("switches to the cheapest supplier that arrives in time, and explains the trade-off", () => {
    const rec = recommendReorder(input({
      suppliers: [
        terms("SLOW-PRIMARY", { isPrimary: true, quotedLeadTimeDays: 40, unitCost: 8 }),
        terms("FAST-PRICEY", { quotedLeadTimeDays: 5, unitCost: 13 }),
        terms("FAST-OK", { quotedLeadTimeDays: 9, unitCost: 11 }),
      ],
    }));
    expect(rec.why).toBe("cheapest_in_time");
    expect(rec.chosen?.supplierCode).toBe("FAST-OK");
    // Ordered by Dec 16 (90 left): 9 + 30 days = 390 − 90 = 300 units at +$3 each; arrives 31 days sooner.
    expect(rec).toMatchObject({ status: "order_later", orderBy: "2026-12-16" });
    expect(rec.tradeOff).toMatchObject({ versus: "SLOW-PRIMARY", extraCost: 900, daysSooner: 31 });
    expect(rec.tradeOff!.unitsSaved).toBeGreaterThan(0);
    expect(rec.tradeOff!.marginProtected).toBeCloseTo(rec.tradeOff!.unitsSaved * (25 - 11));
  });

  it("picks the fastest when nobody arrives in time", () => {
    const rec = recommendReorder(input({
      onHand: 20,
      suppliers: [terms("A", { isPrimary: true, quotedLeadTimeDays: 30 }), terms("B", { quotedLeadTimeDays: 12, unitCost: 12 })],
    }));
    expect(rec).toMatchObject({ why: "fastest_but_late", chosen: { supplierCode: "B" } });
  });

  it("uses the supplier's real lead time once it has enough history", () => {
    const supplier = terms("P", { isPrimary: true, quotedLeadTimeDays: 30, avgActualLeadTimeDays: 41.4, receivedOrders: 5 });
    expect(recommendReorder(input({ suppliers: [supplier] })).chosen).toMatchObject({ leadTimeDays: 41, leadTimeSource: "history" });
    const thin = { ...supplier, receivedOrders: 2 };
    expect(recommendReorder(input({ suppliers: [thin] })).chosen).toMatchObject({ leadTimeDays: 30, leadTimeSource: "quoted" });
  });

  it("counts POs already coming and waits when stock is fine", () => {
    const rec = recommendReorder(input({
      onHand: 500,
      arrivals: [{ date: "2026-12-30", qty: 300 }],
      suppliers: [terms("P", { isPrimary: true, quotedLeadTimeDays: 7 })],
    }));
    // 800 units last 80 days: order 7 days before running out.
    expect(rec).toMatchObject({ status: "order_later", stockoutDate: "2027-03-05", orderBy: "2027-02-26" });
    // Not "order 0": the quantity is for the order-by date (70 left then, the PO already received).
    expect(rec.chosen).toMatchObject({ qty: 300, arrivesOn: "2027-03-05" });
  });

  it("says order now when the deadline is today or past", () => {
    const rec = recommendReorder(input({ onHand: 50, suppliers: [terms("P", { isPrimary: true, quotedLeadTimeDays: 7 })] }));
    expect(rec).toMatchObject({ status: "order_now", orderBy: "2026-12-13" });
  });

  it("says on order when open POs already cover the need", () => {
    const rec = recommendReorder(input({
      onHand: 0,
      arrivals: [{ date: "2026-12-18", qty: 1000 }],
      suppliers: [terms("P", { isPrimary: true, quotedLeadTimeDays: 7 })],
    }));
    expect(rec).toMatchObject({ status: "on_order", stockoutDate: "2026-12-15", chosen: { qty: 0 } });
  });

  it("still recommends without a primary, and says so", () => {
    const rec = recommendReorder(input({ suppliers: [terms("ALT", { quotedLeadTimeDays: 7 })] }));
    expect(rec).toMatchObject({ status: "order_later", flags: { noPrimary: true, noSupplier: false }, chosen: { supplierCode: "ALT" } });
  });

  it("computes a quantity with no supplier at all (no MOQ or case pack) and flags it", () => {
    const rec = recommendReorder(input({ suppliers: [] }));
    expect(rec.flags).toEqual({ noPrimary: false, noSupplier: true });
    expect(rec.chosen).toMatchObject({ leadTimeSource: "assumed", leadTimeDays: 30, qty: 500 });
  });
});

describe("on the sample data", () => {
  const sample = loadSample();
  const date = sample.data.businessDate;
  const recs = sample.products.map((p) => {
    const estimate = estimateDemand({ dates: sample.dates, unitsSold: p.unitsSold, inStock: p.inStock, season: p.season });
    const arrivals = (sample.openLines.get(p.product.sku) ?? []).map((l) => ({ date: expectedArrival(l, date).date, qty: l.qty }));
    const suppliers = sample.supplierTerms(p.product.sku);
    const rec = recommendReorder({
      businessDate: date, onHand: sample.data.inventory.onHand.get(p.product.sku)!, unitPrice: p.product.unitPrice,
      forecast: dailyForecast(estimate, p.season, date, 365), weeklyStdDev: estimate.weeklyStdDev, arrivals,
      suppliers, serviceLevel: 0.95, reviewDays: 30,
    });
    return { p, rec, suppliers };
  });

  it("always respects each supplier's MOQ and case pack", () => {
    for (const { rec, suppliers } of recs) {
      for (const option of rec.options.filter((o) => o.qty > 0)) {
        const t = suppliers.find((s) => s.supplierCode === option.supplierCode)!;
        expect(option.qty).toBeGreaterThanOrEqual(t.moq);
        expect(option.qty % t.casePack).toBe(0);
      }
    }
  });

  it("never says 'order 0 later': a future order has a quantity and arrives after the order-by date", () => {
    const later = recs.filter((r) => r.rec.status === "order_later");
    expect(later.length).toBeGreaterThan(0);
    for (const { rec } of later) {
      expect(rec.chosen.qty).toBeGreaterThan(0);
      expect(rec.chosen.arrivesOn > rec.orderBy!).toBe(true);
    }
  });

  it("gives every product out of stock today an action: order now, or already on order", () => {
    const empty = recs.filter((r) => sample.data.inventory.onHand.get(r.p.product.sku) === 0);
    expect(empty.length).toBeGreaterThan(0);
    for (const r of empty) expect(["order_now", "on_order"]).toContain(r.rec.status);
  });

  it("finds products where a closer supplier beats a late primary", () => {
    const switched = recs.filter((r) => r.rec.why === "cheapest_in_time" || r.rec.why === "fastest_but_late");
    expect(switched.length).toBeGreaterThan(0);
    for (const r of switched.filter((x) => x.rec.tradeOff)) expect(r.rec.tradeOff!.daysSooner).toBeGreaterThan(0);
  });
});
