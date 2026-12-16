// Day-by-day inventory simulation of the client's current spreadsheet process.
// It produces actual sales (limited by stock), purchase orders and today's stock.
// The planner's blind spots (no seasonality, trusts quoted lead times, large MOQs) create the
// stock-outs and excess stock that the app must detect.

import type { Catalog, Supplier, SupplierProduct } from "./catalog";
import { addDays, weekday } from "./dates";
import type { ChannelSeries, DemandHistory } from "./demand";
import type { Random } from "./random";

export type PurchaseOrderLine = { sku: string; qty: number };

export type PurchaseOrder = {
  poNumber: string;
  supplierCode: string;
  orderedAt: string;
  /** Promised date: ordered + supplier's quoted lead time. */
  expectedAt: string;
  /** null while the order is still open. */
  receivedAt: string | null;
  status: "open" | "received";
  lines: PurchaseOrderLine[];
  /** hidden: the day it really arrives (may be after the business date). */
  arrivesAt: string;
};

export type InventoryHistory = {
  /** Units actually sold per day and channel (never more than demand or stock). */
  sales: Map<string, ChannelSeries>;
  purchaseOrders: PurchaseOrder[];
  initialOnHand: Map<string, number>;
  /** Stock at the start of the business date. */
  onHand: Map<string, number>;
  /** hidden: days with lost sales per product. */
  stockoutDays: Map<string, number>;
};

export type InventoryOptions = {
  /** Weekday the planner reviews the spreadsheet (1 = Monday). */
  reviewWeekday: number;
  /** Extra days of cover the planner adds on top of the quoted lead time. */
  bufferDays: number;
  /** Days of cover each order aims to add. */
  orderCoverDays: number;
  /** Days of sales history the planner averages. */
  forecastWindowDays: number;
};

// Tuned so the client looks typical: ~5 inventory turns/year and a few percent of demand lost to stock-outs.
export const DEFAULT_INVENTORY_OPTIONS: InventoryOptions = {
  reviewWeekday: 1,
  bufferDays: 14,
  orderCoverDays: 56,
  forecastWindowDays: 28,
};

/** Optional hooks to plant demo scenarios (see scenarios.ts). */
export type InventoryHooks = {
  /** Return a delay in days to force for this new PO, or undefined to use the supplier's profile. */
  forceDelay?: (po: { supplier: Supplier; expectedAt: string; lines: PurchaseOrderLine[] }) => number | undefined;
};

/** Days late (positive) or early/on time (zero or negative) for one PO, from the supplier's hidden profile. */
function deliveryDelay(rnd: Random, supplier: Supplier): number {
  if (rnd.chance(supplier.onTimeRate)) return -rnd.int(0, 2);
  return Math.max(1, Math.round(supplier.avgDelayDays * rnd.between(0.5, 1.5)));
}

export function simulateInventory(
  rnd: Random,
  catalog: Catalog,
  demand: DemandHistory,
  options: InventoryOptions = DEFAULT_INVENTORY_OPTIONS,
  hooks: InventoryHooks = {},
): InventoryHistory {
  const { dates } = demand;
  const lastDay = dates.at(-1)!;
  const supplierByCode = new Map(catalog.suppliers.map((s) => [s.code, s]));
  const primaryOf = new Map<string, SupplierProduct>(
    catalog.supplierProducts.filter((sp) => sp.isPrimary).map((sp) => [sp.sku, sp]),
  );

  const stock = new Map<string, number>();
  const onOrder = new Map<string, number>();
  const sales = new Map<string, ChannelSeries>();
  const stockoutDays = new Map<string, number>();
  // Planner's view: what sold on days the product was available, and the last estimate made.
  const soldWhenAvailable = new Map<string, number[]>();
  const lastForecast = new Map<string, number>();

  for (const product of catalog.products) {
    const base = demand.baseDailyUnits.get(product.sku)!;
    const lead = supplierByCode.get(primaryOf.get(product.sku)!.supplierCode)!.quotedLeadTimeDays;
    // Opening stock: slow movers sit on a big pile; the rest start with lead time plus a few weeks.
    const coverDays = product.slowMover ? rnd.int(200, 500) : rnd.int(lead + 10, lead + 40);
    stock.set(product.sku, Math.round(base * coverDays));
    onOrder.set(product.sku, 0);
    sales.set(product.sku, { web: [], retail: [] });
    stockoutDays.set(product.sku, 0);
    soldWhenAvailable.set(product.sku, []);
    lastForecast.set(product.sku, base);
  }
  const initialOnHand = new Map(stock);

  const purchaseOrders: PurchaseOrder[] = [];
  const openOrders: PurchaseOrder[] = [];
  const poCountByYear = new Map<string, number>(); // PO numbers restart every year

  dates.forEach((date, i) => {
    // 1. Receive orders arriving today.
    for (const po of openOrders.filter((o) => o.arrivesAt === date)) {
      for (const line of po.lines) {
        stock.set(line.sku, stock.get(line.sku)! + line.qty);
        onOrder.set(line.sku, onOrder.get(line.sku)! - line.qty);
      }
      po.receivedAt = date;
      po.status = "received";
      openOrders.splice(openOrders.indexOf(po), 1);
    }

    // 2. Sell: web first, then the retail order (partially filled if stock runs short).
    for (const product of catalog.products) {
      const sku = product.sku;
      const wanted = demand.bySku.get(sku)!;
      let available = stock.get(sku)!;
      const wasAvailable = available > 0;

      const web = Math.min(wanted.web[i], available);
      available -= web;
      const retail = Math.min(wanted.retail[i], available);
      available -= retail;

      stock.set(sku, available);
      sales.get(sku)!.web.push(web);
      sales.get(sku)!.retail.push(retail);
      if (web < wanted.web[i] || retail < wanted.retail[i]) {
        stockoutDays.set(sku, stockoutDays.get(sku)! + 1);
      }
      if (wasAvailable) soldWhenAvailable.get(sku)!.push(web + retail);
    }

    // 3. Weekly spreadsheet review: one PO per supplier with every product below its reorder point.
    if (weekday(date) !== options.reviewWeekday) return;
    const linesBySupplier = new Map<string, PurchaseOrderLine[]>();

    for (const product of catalog.products) {
      const sku = product.sku;
      const link = primaryOf.get(sku)!;
      const supplier = supplierByCode.get(link.supplierCode)!;

      // Planner's forecast: plain average of recent sales on in-stock days (no seasonality).
      const recent = soldWhenAvailable.get(sku)!.slice(-options.forecastWindowDays);
      const forecast = recent.length >= 7 ? recent.reduce((s, v) => s + v, 0) / recent.length : lastForecast.get(sku)!;
      lastForecast.set(sku, forecast);

      const position = stock.get(sku)! + onOrder.get(sku)!;
      const reorderPoint = forecast * (supplier.quotedLeadTimeDays + options.bufferDays);
      if (position >= reorderPoint) continue;

      const target = forecast * (supplier.quotedLeadTimeDays + options.bufferDays + options.orderCoverDays);
      const needed = Math.max(link.moq, target - position);
      const qty = Math.ceil(needed / link.casePack) * link.casePack;

      onOrder.set(sku, onOrder.get(sku)! + qty);
      const lines = linesBySupplier.get(supplier.code) ?? [];
      lines.push({ sku, qty });
      linesBySupplier.set(supplier.code, lines);
    }

    for (const [supplierCode, lines] of linesBySupplier) {
      const supplier = supplierByCode.get(supplierCode)!;
      const expectedAt = addDays(date, supplier.quotedLeadTimeDays);
      const naturalDelay = deliveryDelay(rnd, supplier); // always drawn, so forcing one PO doesn't shift the rest
      const delay = hooks.forceDelay?.({ supplier, expectedAt, lines }) ?? naturalDelay;
      const arrivesAt = addDays(expectedAt, delay);
      const year = date.slice(0, 4);
      const sequence = (poCountByYear.get(year) ?? 0) + 1;
      poCountByYear.set(year, sequence);
      const po: PurchaseOrder = {
        poNumber: `PO-${year}-${String(sequence).padStart(4, "0")}`,
        supplierCode,
        orderedAt: date,
        expectedAt,
        receivedAt: null,
        status: "open",
        lines,
        arrivesAt,
      };
      purchaseOrders.push(po);
      openOrders.push(po);
    }
  });

  // Orders still in openOrders arrive after the history: they are the open POs at the business date.
  if (openOrders.some((po) => po.arrivesAt <= lastDay)) throw new Error("An order missed its arrival day");

  return { sales, purchaseOrders, initialOnHand, onHand: stock, stockoutDays };
}
