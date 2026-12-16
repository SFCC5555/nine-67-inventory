// Test helper: turns the generated sample data into the inputs the business logic receives, plus the hidden
// truth (real expected demand) to measure the logic against. Only used by tests.

import { addDays, daysBetween } from "@/lib/dates";
import { seasonalFactor } from "@/scripts/sample-data/demand";
import { generateSampleData } from "@/scripts/sample-data/generate";
import type { PastPoLine } from "./backtest";
import type { OpenPoLine } from "./projection";
import type { SupplierTerms } from "./reorder";
import { categorySeasonality, type Seasonality } from "./seasonality";
import { endedInStock, rebuildClosingStock } from "./stock-history";

export function loadSample() {
  const data = generateSampleData();
  const { dates } = data.demand;
  const days = dates.length;
  const dayIndex = new Map(dates.map((d, i) => [d, i]));
  const categoryOf = new Map(data.catalog.categories.map((c) => [c.id, c]));

  const unitsSold = new Map<string, number[]>();
  const receipts = new Map<string, number[]>();
  for (const p of data.catalog.products) {
    const s = data.inventory.sales.get(p.sku)!;
    unitsSold.set(p.sku, s.web.map((w, i) => w + s.retail[i]));
    receipts.set(p.sku, new Array(days).fill(0));
  }
  for (const po of data.inventory.purchaseOrders) {
    const i = po.receivedAt ? dayIndex.get(po.receivedAt) : undefined;
    if (i === undefined) continue;
    for (const line of po.lines) receipts.get(line.sku)![i] += line.qty;
  }

  const seasons = new Map<string, Seasonality>();
  for (const category of data.catalog.categories) {
    const total = new Array<number>(days).fill(0);
    for (const p of data.catalog.products.filter((x) => x.category === category.id)) {
      unitsSold.get(p.sku)!.forEach((u, i) => (total[i] += u));
    }
    seasons.set(category.id, categorySeasonality(dates[0], total));
  }

  const products = data.catalog.products.map((p) => {
    const sold = unitsSold.get(p.sku)!;
    const closing = rebuildClosingStock(data.inventory.onHand.get(p.sku)!, sold, receipts.get(p.sku)!);
    return { product: p, unitsSold: sold, receipts: receipts.get(p.sku)!, closing, inStock: endedInStock(closing), season: seasons.get(p.category)! };
  });

  // Supplier's average delay on late deliveries, like v_supplier_performance.avg_delay_days_when_late.
  const delays = new Map<string, number[]>();
  for (const po of data.inventory.purchaseOrders) {
    if (!po.receivedAt) continue;
    const late = daysBetween(po.expectedAt, po.receivedAt);
    if (late > 0) delays.set(po.supplierCode, [...(delays.get(po.supplierCode) ?? []), late]);
  }
  const avgDelay = (code: string) => {
    const d = delays.get(code);
    return d ? d.reduce((s, v) => s + v, 0) / d.length : null;
  };
  const openLines = new Map<string, OpenPoLine[]>();
  for (const po of data.inventory.purchaseOrders.filter((o) => o.status === "open")) {
    for (const line of po.lines) {
      const entry = { poNumber: po.poNumber, supplierCode: po.supplierCode, expectedAt: po.expectedAt, qty: line.qty, supplierAvgDelayDays: avgDelay(po.supplierCode) };
      openLines.set(line.sku, [...(openLines.get(line.sku) ?? []), entry]);
    }
  }

  // Supplier terms per product, with real lead times from received POs (like v_supplier_performance).
  const leadTimes = new Map<string, number[]>();
  for (const po of data.inventory.purchaseOrders) {
    if (po.receivedAt) leadTimes.set(po.supplierCode, [...(leadTimes.get(po.supplierCode) ?? []), daysBetween(po.orderedAt, po.receivedAt)]);
  }
  const supplierByCode = new Map(data.catalog.suppliers.map((s) => [s.code, s]));
  const supplierTerms = (sku: string): SupplierTerms[] =>
    data.catalog.supplierProducts.filter((sp) => sp.sku === sku).map((sp) => {
      const supplier = supplierByCode.get(sp.supplierCode)!;
      const history = leadTimes.get(sp.supplierCode) ?? [];
      return {
        supplierCode: sp.supplierCode, supplierName: supplier.name, unitCost: sp.unitCost, moq: sp.moq, casePack: sp.casePack,
        isPrimary: sp.isPrimary, quotedLeadTimeDays: supplier.quotedLeadTimeDays,
        avgActualLeadTimeDays: history.length ? history.reduce((s, v) => s + v, 0) / history.length : null,
        receivedOrders: history.length,
      };
    });

  // Every PO line of a product over the year, as the backtest sees them.
  const poLines = (sku: string): PastPoLine[] =>
    data.inventory.purchaseOrders.flatMap((po) =>
      po.lines.filter((l) => l.sku === sku).map((l) => ({
        poNumber: po.poNumber, supplierCode: po.supplierCode, orderedAt: po.orderedAt, expectedAt: po.expectedAt,
        receivedAt: po.receivedAt, qty: l.qty, supplierAvgDelayDays: avgDelay(po.supplierCode),
      })),
    );

  /** Hidden truth: expected units of a product for each of the next `days` days from the business date. */
  const trueDailyDemand = (sku: string, days: number) => {
    const p = data.catalog.products.find((x) => x.sku === sku)!;
    const category = categoryOf.get(p.category)!;
    return Array.from({ length: days }, (_, j) => {
      const growth = Math.pow(1 + category.yearlyGrowth, (j + 1) / 365);
      return data.demand.baseDailyUnits.get(sku)! * seasonalFactor(category, addDays(data.businessDate, j)) * growth;
    });
  };
  const trueDemand = (sku: string, horizon: number) => trueDailyDemand(sku, horizon).reduce((s, v) => s + v, 0);

  return { data, dates, products, openLines, supplierTerms, poLines, trueDailyDemand, trueDemand };
}
