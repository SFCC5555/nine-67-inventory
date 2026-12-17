import { beforeAll, describe, expect, it } from "vitest";
import { analyzeInventory, type InventoryAnalysis } from "@/lib/inventory/analyze";
import { sampleAsInventoryData } from "@/lib/inventory/sample-inventory-data";
import type { ValueAnalysis } from "@/lib/inventory/analytics";
import { valueRoi } from "@/lib/inventory/roi";
import { runTool, toolDefinitions } from "./tools";

let analysis: InventoryAnalysis;
beforeAll(() => {
  analysis = analyzeInventory(sampleAsInventoryData());
});

const ok = (name: string, input: unknown) => {
  const out = runTool(analysis, name, input);
  if (!out.ok) throw new Error(out.error);
  return out.result;
};

describe("tool definitions", () => {
  it("exposes every tool with a JSON Schema object and no $schema key", () => {
    const defs = toolDefinitions();
    expect(defs.map((d) => d.name)).toEqual([
      "get_priority_list",
      "find_products",
      "get_product_detail",
      "list_stockout_risks",
      "list_excess_stock",
      "get_reorder_recommendation",
      "get_supplier_performance",
      "rank_products",
      "get_analytics_summary",
    ]);
    for (const d of defs) {
      expect(d.input_schema.type).toBe("object");
      expect(d.input_schema).not.toHaveProperty("$schema");
    }
  });
});

describe("runTool", () => {
  it("returns the same ranking and totals as Today", () => {
    const r = ok("get_priority_list", { limit: 3 }) as { alerts: { sku: string; rank: number }[]; totals: { latePurchaseOrders: number } };
    expect(r.alerts.map((x) => x.sku)).toEqual(analysis.ranked.slice(0, 3).map((x) => x.sku));
    expect(r.totals.latePurchaseOrders).toBe(analysis.totals.latePos);
  });

  it("applies defaults and filters", () => {
    const r = ok("get_priority_list", { reason: "late_po" }) as { alerts: { reason: string }[] };
    expect(r.alerts.length).toBeGreaterThan(0);
    expect(r.alerts.every((x) => x.reason === "late_po")).toBe(true);
  });

  it("finds products by name words and SKU, case-insensitive", () => {
    const sku = analysis.products[0].product.sku;
    const bySku = ok("find_products", { query: sku.toLowerCase() }) as { products: { sku: string }[] };
    expect(bySku.products[0].sku).toBe(sku);
  });

  it("lists the products a supplier sells, optionally only where it is primary", () => {
    const code = analysis.products[0].suppliers[0].supplierCode;
    const sells = analysis.products.filter((p) => p.suppliers.some((t) => t.supplierCode === code)).length;
    const primary = analysis.products.filter((p) => p.suppliers.some((t) => t.supplierCode === code && t.isPrimary)).length;
    expect((ok("find_products", { supplier: code.toLowerCase() }) as { matches: number }).matches).toBe(sells);
    expect((ok("find_products", { supplier: code, primaryOnly: true }) as { matches: number }).matches).toBe(primary);
  });

  it("gives a product's detail with the reorder recommendation", () => {
    const top = analysis.ranked.find((r) => r.alert.reason === "stockout")!;
    const r = ok("get_product_detail", { sku: top.sku.toLowerCase() }) as { sku: string; recommendation: { quantity: number } };
    expect(r.sku).toBe(top.sku);
    expect(r.recommendation.quantity).toBe(analysis.bySku.get(top.sku)!.recommendation.chosen.qty);
  });

  it("lists stock-outs inside the horizon, soonest first", () => {
    const r = ok("list_stockout_risks", { horizonDays: 30 }) as { products: { stockoutDate: string }[]; horizonEnds: string };
    const dates = r.products.map((p) => p.stockoutDate);
    expect(dates).toEqual([...dates].sort());
    expect(dates.every((d) => d <= r.horizonEnds)).toBe(true);
  });

  it("lists excess stock by cash tied up", () => {
    const r = ok("list_excess_stock", {}) as { minCoverDays: number; products: { excessValueAtCost: number; coverDays: number }[] };
    expect(r.minCoverDays).toBe(120);
    const values = r.products.map((p) => p.excessValueAtCost);
    expect(values).toEqual([...values].sort((a, b) => b - a));
  });

  it("compares suppliers for a product and marks the recommended one", () => {
    const sku = analysis.products.find((p) => p.suppliers.length > 1)!.product.sku;
    const r = ok("get_reorder_recommendation", { sku }) as { suppliers: { recommended: boolean }[] };
    expect(r.suppliers.filter((s) => s.recommended)).toHaveLength(1);
  });

  it("ranks suppliers from least to most reliable", () => {
    const r = ok("get_supplier_performance", {}) as { suppliers: { onTimeRate: number | null }[] };
    const rates = r.suppliers.map((s) => s.onTimeRate ?? 1);
    expect(rates).toEqual([...rates].sort((a, b) => a - b));
  });

  it.each([
    ["an unknown tool", "drop_table", {}, /Unknown tool/],
    ["an unknown SKU", "get_product_detail", { sku: "NOPE-1" }, /No product with SKU/],
    ["an out-of-range limit", "get_priority_list", { limit: 500 }, /Invalid input/],
    ["a missing SKU", "get_reorder_recommendation", {}, /Invalid input/],
  ])("turns %s into an error result the model can correct", (_, name, input, message) => {
    const out = runTool(analysis, name, input);
    expect(out.ok).toBe(false);
    if (!out.ok) expect(out.error).toMatch(message);
  });
});

describe("rank_products", () => {
  type Ranked = { products: { sku: string; unitsSold: number; revenue: number }[] };
  it("ranks active products by units sold, best first, with the same totals as the Products sort", () => {
    const r = ok("rank_products", { limit: 5 }) as Ranked;
    expect(r.products).toHaveLength(5);
    const units = r.products.map((p) => p.unitsSold);
    expect([...units].sort((x, y) => y - x)).toEqual(units);
    const top = analysis.bySku.get(r.products[0].sku)!;
    expect(r.products[0].unitsSold).toBe(top.product.dailyUnits.slice(-90).reduce((s, u) => s + u, 0));
    const best = Math.max(...analysis.products.filter((p) => p.product.isActive).map((p) => p.product.dailyUnits.slice(-90).reduce((s, u) => s + u, 0)));
    expect(r.products[0].unitsSold).toBe(best);
  });

  it("lists the slowest movers by revenue within a category", () => {
    const cat = analysis.products[0].product.category;
    const r = ok("rank_products", { by: "revenue", order: "asc", category: cat, limit: 25 }) as Ranked;
    const revenue = r.products.map((p) => p.revenue);
    expect([...revenue].sort((x, y) => x - y)).toEqual(revenue);
    expect(r.products.every((p) => analysis.bySku.get(p.sku)!.product.category === cat)).toBe(true);
  });
});

describe("get_analytics_summary", () => {
  const value = {
    businessDate: "2026-12-15",
    backtest: {
      from: "2025-12-15",
      summary: { stockouts: 3, stockoutDays: 20, lostMargin: 9_000, warned: 2, avgWarningDays: 30, preventable: 1, preventableMargin: 5_000, preventableDays: 8 },
      episodes: [{ sku: "GS-014", name: "Photo Frame, Gold", category: "Gifts & Seasonal", start: "2026-11-01", days: 8, lostUnits: 100, lostMargin: 5_000, firstWarning: "2026-09-20", warningDays: 42, preventable: true }],
    },
    projection: { days: 90, app: { lostMargin: 1_000, avgInventoryValue: 90_000 }, spreadsheet: { lostMargin: 2_000, avgInventoryValue: 100_000 } },
  } as ValueAnalysis;
  const assumptions = { carryingCostRate: 0.25, plannerHoursPerWeek: 10, plannerHourlyCost: 45, appCostPerYear: 30_000 };

  it("returns the ROI, projection and backtest exactly as the Analytics screen computes them", () => {
    const out = runTool(analysis, "get_analytics_summary", {}, { value: { value, computedAt: "2026-12-17T10:00:00Z", assumptions, roi: valueRoi(value, assumptions) } });
    if (!out.ok) throw new Error(out.error);
    const r = out.result as { roi: { benefitPerYear: number; breakdownPerYear: { carryingCostAvoided: number } }; backtestLast12Months: { costliest: unknown[] } };
    expect(r.roi.benefitPerYear).toBe(Math.round(valueRoi(value, assumptions).headline.benefit));
    expect(r.roi.breakdownPerYear.carryingCostAvoided).toBe(2_500);
    expect(r.backtestLast12Months.costliest).toHaveLength(1);
  });

  it("tells the model when the value isn't available", () => {
    const out = runTool(analysis, "get_analytics_summary", {});
    expect(out.ok).toBe(false);
  });
});
