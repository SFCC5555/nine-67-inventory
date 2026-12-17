import { describe, expect, it } from "vitest";
import { daysBetween } from "@/lib/dates";
import { generateSampleData } from "@/scripts/sample-data/generate";
import { analyzeInventory, type InventoryData } from "./analyze";
import { dailyForecast, estimateDemand } from "./demand";
import { productAlerts } from "./priority";
import { expectedArrival, projectStock } from "./projection";
import { recommendReorder } from "./reorder";
import { loadSample } from "./sample-fixture";

const round1 = (n: number) => Math.round(n * 10) / 10;
const avg = (xs: number[]) => (xs.length ? xs.reduce((s, v) => s + v, 0) / xs.length : null);

/** The sample data shaped as the server loads it from Supabase (supplier metrics rounded like the view). */
function sampleAsInventoryData(): InventoryData {
  const data = generateSampleData();
  const productId = new Map(data.catalog.products.map((p, i) => [p.sku, i + 1]));
  const supplierId = new Map(data.catalog.suppliers.map((s, i) => [s.code, i + 1]));
  const received = data.inventory.purchaseOrders.filter((po) => po.receivedAt);
  return {
    businessDate: data.businessDate,
    settings: { serviceLevel: 0.95, reviewDays: 30, excessDays: 120, carryingCostRate: 0.25 },
    historyStart: data.demand.dates[0],
    products: data.catalog.products.map((p) => {
      const s = data.inventory.sales.get(p.sku)!;
      return {
        id: productId.get(p.sku)!,
        sku: p.sku,
        name: p.name,
        category: p.category,
        unitPrice: p.unitPrice,
        isActive: true,
        onHand: data.inventory.onHand.get(p.sku)!,
        dailyUnits: s.web.map((w, i) => w + s.retail[i]),
      };
    }),
    suppliers: data.catalog.suppliers.map((s) => {
      const mine = received.filter((po) => po.supplierCode === s.code);
      const leadTime = avg(mine.map((po) => daysBetween(po.orderedAt, po.receivedAt!)));
      const delays = mine.map((po) => daysBetween(po.expectedAt, po.receivedAt!)).filter((d) => d > 0);
      const delay = avg(delays);
      return {
        id: supplierId.get(s.code)!,
        code: s.code,
        name: s.name,
        quotedLeadTimeDays: s.quotedLeadTimeDays,
        avgActualLeadTimeDays: leadTime === null ? null : round1(leadTime),
        receivedOrders: mine.length,
        onTimeRate: mine.length ? (mine.length - delays.length) / mine.length : null,
        avgDelayDaysWhenLate: delay === null ? null : round1(delay),
      };
    }),
    supplierProducts: data.catalog.supplierProducts.map((sp) => ({
      productId: productId.get(sp.sku)!,
      supplierId: supplierId.get(sp.supplierCode)!,
      unitCost: sp.unitCost,
      moq: sp.moq,
      casePack: sp.casePack,
      isPrimary: sp.isPrimary,
    })),
    purchaseOrders: data.inventory.purchaseOrders.map((po) => ({
      poNumber: po.poNumber,
      supplierId: supplierId.get(po.supplierCode)!,
      status: po.status,
      orderedAt: po.orderedAt,
      expectedAt: po.expectedAt,
      receivedAt: po.receivedAt,
      lines: po.lines.map((l) => ({ productId: productId.get(l.sku)!, qty: l.qty })),
    })),
  };
}

describe("analyzeInventory on the sample data", () => {
  const analysis = analyzeInventory(sampleAsInventoryData());

  it("raises the same alerts as the step-by-step chain the logic tests use", () => {
    const sample = loadSample();
    const date = sample.data.businessDate;
    const reasonsBySku = (sku: string) => {
      const p = sample.products.find((x) => x.product.sku === sku)!;
      const estimate = estimateDemand({ dates: sample.dates, unitsSold: p.unitsSold, inStock: p.inStock, season: p.season });
      const forecast = dailyForecast(estimate, p.season, date, 365);
      const openPos = (sample.openLines.get(sku) ?? []).map((line) => ({ line, arrival: expectedArrival(line, date) }));
      const arrivals = openPos.map((o) => ({ date: o.arrival.date, qty: o.line.qty }));
      const onHand = sample.data.inventory.onHand.get(sku)!;
      const recommendation = recommendReorder({
        businessDate: date, onHand, unitPrice: p.product.unitPrice, forecast, weeklyStdDev: estimate.weeklyStdDev,
        arrivals, suppliers: sample.supplierTerms(sku), serviceLevel: 0.95, reviewDays: 30,
      });
      return productAlerts({
        businessDate: date, onHand, unitPrice: p.product.unitPrice, unitCost: recommendation.chosen.unitCost, forecast,
        projection: projectStock(onHand, date, forecast, arrivals), recommendation, openPos,
        reviewDays: 30, excessDays: 120, carryingCostRate: 0.25,
      }).map((a) => a.reason);
    };
    for (const p of analysis.products) expect(p.alerts.map((a) => a.reason), p.product.sku).toEqual(reasonsBySku(p.product.sku));
  });

  it("finds the problems the sample data plants and ranks them by dollars", () => {
    expect(analysis.products).toHaveLength(200);
    expect(analysis.totals.stockoutsNext30Days).toBeGreaterThan(5);
    expect(analysis.totals.latePos).toBeGreaterThanOrEqual(4);
    expect(analysis.ranked.filter((r) => r.alert.reason === "excess").length).toBeGreaterThanOrEqual(15);
    for (let i = 1; i < analysis.ranked.length; i++) {
      expect(analysis.ranked[i - 1].alert.usdAtRisk).toBeGreaterThanOrEqual(analysis.ranked[i].alert.usdAtRisk);
    }
  });

  it("lists suppliers with overdue POs, worst first", () => {
    expect(analysis.lateSuppliers.length).toBeGreaterThan(0);
    const late = analysis.lateSuppliers.map((s) => s.maxDaysLate);
    expect(late).toEqual([...late].sort((a, b) => b - a));
    expect(analysis.lateSuppliers.reduce((s, x) => s + x.poNumbers.length, 0)).toBe(analysis.totals.latePos);
  });
});

describe("analyzeInventory edge cases", () => {
  const base = sampleAsInventoryData();

  it("keeps inactive products viewable but never alerts on them", () => {
    // Make the first product inactive and give it a problem it would otherwise be flagged for (no stock).
    const data = {
      ...base,
      products: base.products.map((p, i) => (i === 0 ? { ...p, isActive: false, onHand: 0 } : p)),
    };
    const analysis = analyzeInventory(data);
    const sku = base.products[0].sku;
    expect(analysis.products).toHaveLength(200);
    expect(analysis.bySku.get(sku)?.alerts).toEqual([]);
    expect(analysis.ranked.some((r) => r.sku === sku)).toBe(false);
  });

  it("still recommends something for a product with no supplier", () => {
    const sku = base.products[0].sku;
    const data = { ...base, supplierProducts: base.supplierProducts.filter((sp) => sp.productId !== base.products[0].id) };
    const p = analyzeInventory(data).bySku.get(sku)!;
    expect(p.recommendation.flags.noSupplier).toBe(true);
  });
});
