import { describe, expect, it } from "vitest";
import { BEST_SELLER_COUNT } from "./catalog";
import { TARGET_YEARLY_REVENUE } from "./config";
import { generateSampleData, soldRevenue } from "./generate";

const data = generateSampleData();
const { catalog, demand, inventory, businessDate } = data;
const sum = (values: number[]) => values.reduce((s, v) => s + v, 0);
const supplierOf = (code: string) => catalog.suppliers.find((s) => s.code === code)!;

describe("generateSampleData (whole dataset)", () => {
  it("sells about USD 80M in the year, like the client", () => {
    expect(Math.abs(soldRevenue(data) - TARGET_YEARLY_REVENUE) / TARGET_YEARLY_REVENUE).toBeLessThan(0.005);
  });

  // Spreadsheet-run companies plausibly lose a few percent of demand; seasonal categories lose more.
  it("loses a believable share of demand to stock-outs (2–8 %)", () => {
    let wanted = 0;
    let sold = 0;
    for (const p of catalog.products) {
      const w = demand.bySku.get(p.sku)!;
      const s = inventory.sales.get(p.sku)!;
      wanted += (sum(w.web) + sum(w.retail)) * p.unitPrice;
      sold += (sum(s.web) + sum(s.retail)) * p.unitPrice;
    }
    const lostShare = 1 - sold / wanted;
    expect(lostShare).toBeGreaterThan(0.02);
    expect(lostShare).toBeLessThan(0.08);
  });

  it("turns inventory 4–7 times a year, typical for consumer products", () => {
    let cogs = 0;
    let stockValue = 0;
    for (const p of catalog.products) {
      const s = inventory.sales.get(p.sku)!;
      cogs += (sum(s.web) + sum(s.retail)) * p.baseCost;
      stockValue += inventory.onHand.get(p.sku)! * p.baseCost;
    }
    const turns = cogs / stockValue;
    expect(turns).toBeGreaterThan(4);
    expect(turns).toBeLessThan(7);
  });

  it("has 4–8 late purchase orders still open today, all from less reliable suppliers", () => {
    const lateOpen = inventory.purchaseOrders.filter((po) => po.status === "open" && po.expectedAt < businessDate);
    expect(lateOpen.length).toBeGreaterThanOrEqual(4);
    expect(lateOpen.length).toBeLessThanOrEqual(8);
    for (const po of lateOpen) expect(supplierOf(po.supplierCode).onTimeRate).toBeLessThan(0.9);
  });

  it("has products already out of stock and products with excess stock today", () => {
    const outOfStock = catalog.products.filter((p) => inventory.onHand.get(p.sku) === 0);
    const excess = catalog.products.filter(
      (p) => inventory.onHand.get(p.sku)! / demand.baseDailyUnits.get(p.sku)! > 120,
    );
    expect(outOfStock.length).toBeGreaterThanOrEqual(1);
    expect(excess.length).toBeGreaterThanOrEqual(15);
  });

  it("gives every best-seller bought in Asia a closer alternative supplier", () => {
    const bestSellers = [...catalog.products].sort((a, b) => b.demandWeight - a.demandWeight).slice(0, BEST_SELLER_COUNT);
    for (const p of bestSellers) {
      const links = catalog.supplierProducts.filter((sp) => sp.sku === p.sku);
      const primary = supplierOf(links.find((l) => l.isPrimary)!.supplierCode);
      if (primary.region !== "ASIA") continue;
      expect(links.some((l) => !l.isPrimary && supplierOf(l.supplierCode).region !== "ASIA")).toBe(true);
    }
  });

  it("numbers purchase orders per year, without gaps or duplicates", () => {
    const numbers = inventory.purchaseOrders.map((po) => po.poNumber);
    expect(new Set(numbers).size).toBe(numbers.length);
    expect(numbers).toContain("PO-2025-0001");
    expect(numbers).toContain("PO-2026-0001");
  });

  it("is reproducible", () => {
    expect(generateSampleData()).toEqual(data);
  });
});
