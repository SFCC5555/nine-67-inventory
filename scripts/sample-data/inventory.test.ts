import { describe, expect, it } from "vitest";
import { buildCatalog } from "./catalog";
import { BUSINESS_DATE, HISTORY_DAYS, SEED, TARGET_YEARLY_REVENUE, WEB_SHARE } from "./config";
import { addDays } from "./dates";
import { buildDemand } from "./demand";
import { simulateInventory } from "./inventory";
import { createRandom } from "./random";

const build = () => {
  const rnd = createRandom(SEED);
  const catalog = buildCatalog(rnd);
  const demand = buildDemand(rnd, catalog, {
    lastDay: addDays(BUSINESS_DATE, -1),
    days: HISTORY_DAYS,
    targetYearlyRevenue: TARGET_YEARLY_REVENUE,
    webShare: WEB_SHARE,
  });
  const inventory = simulateInventory(rnd, catalog, demand);
  return { catalog, demand, inventory };
};

const { catalog, demand, inventory } = build();
const sum = (values: number[]) => values.reduce((s, v) => s + v, 0);

describe("simulateInventory", () => {
  it("never sells more than was demanded", () => {
    for (const { sku } of catalog.products) {
      const wanted = demand.bySku.get(sku)!;
      const sold = inventory.sales.get(sku)!;
      sold.web.forEach((u, i) => expect(u).toBeLessThanOrEqual(wanted.web[i]));
      sold.retail.forEach((u, i) => expect(u).toBeLessThanOrEqual(wanted.retail[i]));
    }
  });

  it("balances stock: opening + received − sold = closing, never negative", () => {
    for (const { sku } of catalog.products) {
      const received = sum(
        inventory.purchaseOrders
          .filter((po) => po.status === "received")
          .flatMap((po) => po.lines.filter((l) => l.sku === sku).map((l) => l.qty)),
      );
      const sold = inventory.sales.get(sku)!;
      const closing = inventory.initialOnHand.get(sku)! + received - sum(sold.web) - sum(sold.retail);
      expect(inventory.onHand.get(sku)).toBe(closing);
      expect(closing).toBeGreaterThanOrEqual(0);
    }
  });

  it("orders each product from its primary supplier, respecting MOQ and case pack", () => {
    for (const po of inventory.purchaseOrders) {
      for (const line of po.lines) {
        const link = catalog.supplierProducts.find((sp) => sp.sku === line.sku && sp.isPrimary)!;
        expect(link.supplierCode).toBe(po.supplierCode);
        expect(line.qty).toBeGreaterThanOrEqual(link.moq);
        expect(line.qty % link.casePack).toBe(0);
      }
    }
  });

  it("keeps PO dates consistent with the supplier's quoted lead time", () => {
    for (const po of inventory.purchaseOrders) {
      const supplier = catalog.suppliers.find((s) => s.code === po.supplierCode)!;
      expect(po.expectedAt).toBe(addDays(po.orderedAt, supplier.quotedLeadTimeDays));
      if (po.status === "received") expect(po.receivedAt! > po.orderedAt).toBe(true);
      else expect(po.receivedAt).toBeNull();
    }
  });

  it("lets the measured on-time rate approach each supplier's hidden one", () => {
    for (const supplier of catalog.suppliers) {
      const received = inventory.purchaseOrders.filter(
        (po) => po.supplierCode === supplier.code && po.status === "received",
      );
      if (received.length < 20) continue; // too few orders to measure
      const onTime = received.filter((po) => po.receivedAt! <= po.expectedAt).length / received.length;
      expect(Math.abs(onTime - supplier.onTimeRate)).toBeLessThan(0.2);
    }
  });

  it("produces the client's problem: stock-outs and open purchase orders at the business date", () => {
    const productsWithStockouts = [...inventory.stockoutDays.values()].filter((d) => d > 0).length;
    expect(productsWithStockouts).toBeGreaterThanOrEqual(10);
    expect(inventory.purchaseOrders.some((po) => po.status === "open")).toBe(true);
  });

  it("is reproducible with the same seed", () => {
    expect(build().inventory).toEqual(inventory);
  });
});
