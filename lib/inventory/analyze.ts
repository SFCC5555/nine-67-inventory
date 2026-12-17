// Runs the whole chain for every product: history → demand → forecast → projection → reorder → alerts.
// Pure (no database): the server loads InventoryData once per request and every screen reads from the result,
// so Today, Products and the agent always show the same numbers.
import { addDays, daysBetween } from "@/lib/dates";
import { dailyForecast, estimateDemand, type DemandEstimate } from "./demand";
import { alertTotals, productAlerts, rankAlerts, type Alert } from "./priority";
import { daysOfCover, expectedArrival, projectStock, type ExpectedArrival, type OpenPoLine, type Projection } from "./projection";
import { recommendReorder, type Recommendation, type SupplierTerms } from "./reorder";
import { categorySeasonality, type Seasonality } from "./seasonality";
import { endedInStock, rebuildClosingStock } from "./stock-history";

/** Days forecast ahead (covers the longest lead time + review period, and the excess threshold). */
export const FORECAST_DAYS = 365;

export type InventoryData = {
  businessDate: string;
  settings: { serviceLevel: number; reviewDays: number; excessDays: number; carryingCostRate: number };
  /** First day of the sales history; every product's dailyUnits starts here and ends the day before businessDate. */
  historyStart: string;
  products: {
    id: number;
    sku: string;
    name: string;
    category: string;
    unitPrice: number;
    isActive: boolean;
    onHand: number;
    dailyUnits: number[];
  }[];
  suppliers: {
    id: number;
    code: string;
    name: string;
    city: string;
    country: string;
    quotedLeadTimeDays: number;
    /** From v_supplier_performance (null when the supplier has no received orders yet). */
    avgActualLeadTimeDays: number | null;
    receivedOrders: number;
    onTimeRate: number | null;
    avgDelayDaysWhenLate: number | null;
  }[];
  supplierProducts: { productId: number; supplierId: number; unitCost: number; moq: number; casePack: number; isPrimary: boolean }[];
  purchaseOrders: {
    poNumber: string;
    supplierId: number;
    status: "open" | "received" | "cancelled";
    orderedAt: string;
    expectedAt: string;
    receivedAt: string | null;
    lines: { productId: number; qty: number }[];
  }[];
};

export type ProductAnalysis = {
  product: InventoryData["products"][number];
  season: Seasonality;
  estimate: DemandEstimate;
  forecast: number[];
  /** "Do nothing" projection: current stock plus open POs. */
  projection: Projection;
  coverDays: number;
  openPos: { line: OpenPoLine; arrival: ExpectedArrival }[];
  suppliers: SupplierTerms[];
  recommendation: Recommendation;
  alerts: Alert[];
  /** Cost used for margin and stock value (the chosen supplier's). */
  unitCost: number;
};

export type RankedAlert = { sku: string; name: string; category: string; alert: Alert; recommendation: Recommendation };

export function analyzeInventory(data: InventoryData) {
  const { businessDate, settings } = data;
  const days = daysBetween(data.historyStart, businessDate);
  const dates = Array.from({ length: days }, (_, i) => addDays(data.historyStart, i));
  const supplierById = new Map(data.suppliers.map((s) => [s.id, s]));

  // Units received per product per day (received POs), to rebuild past stock and spot stock-out days.
  const receipts = new Map<number, number[]>();
  for (const po of data.purchaseOrders) {
    if (po.status !== "received" || !po.receivedAt) continue;
    const i = daysBetween(data.historyStart, po.receivedAt);
    if (i < 0 || i >= days) continue;
    for (const line of po.lines) {
      const row = receipts.get(line.productId) ?? new Array<number>(days).fill(0);
      row[i] += line.qty;
      receipts.set(line.productId, row);
    }
  }

  // Seasonality is measured per category: a single product's history is too noisy.
  const seasons = new Map<string, Seasonality>();
  for (const category of new Set(data.products.map((p) => p.category))) {
    const total = new Array<number>(days).fill(0);
    for (const p of data.products.filter((x) => x.category === category)) p.dailyUnits.forEach((u, i) => (total[i] += u));
    seasons.set(category, categorySeasonality(data.historyStart, total));
  }

  const openLines = new Map<number, OpenPoLine[]>();
  for (const po of data.purchaseOrders.filter((o) => o.status === "open")) {
    const supplier = supplierById.get(po.supplierId);
    for (const line of po.lines) {
      const entry: OpenPoLine = {
        poNumber: po.poNumber,
        supplierCode: supplier?.code ?? "?",
        expectedAt: po.expectedAt,
        qty: line.qty,
        supplierAvgDelayDays: supplier?.avgDelayDaysWhenLate ?? null,
      };
      openLines.set(line.productId, [...(openLines.get(line.productId) ?? []), entry]);
    }
  }

  const termsByProduct = new Map<number, SupplierTerms[]>();
  for (const sp of data.supplierProducts) {
    const s = supplierById.get(sp.supplierId);
    if (!s) continue;
    const terms: SupplierTerms = {
      supplierCode: s.code,
      supplierName: s.name,
      unitCost: sp.unitCost,
      moq: sp.moq,
      casePack: sp.casePack,
      isPrimary: sp.isPrimary,
      quotedLeadTimeDays: s.quotedLeadTimeDays,
      avgActualLeadTimeDays: s.avgActualLeadTimeDays,
      receivedOrders: s.receivedOrders,
    };
    termsByProduct.set(sp.productId, [...(termsByProduct.get(sp.productId) ?? []), terms]);
  }

  // Inactive products are analyzed so their page still works (and an admin can reactivate them), but they never
  // raise alerts, so they stay out of Today and the totals.
  const products: ProductAnalysis[] = data.products.map((product) => {
    const season = seasons.get(product.category)!;
    const closing = rebuildClosingStock(product.onHand, product.dailyUnits, receipts.get(product.id) ?? new Array(days).fill(0));
    const estimate = estimateDemand({ dates, unitsSold: product.dailyUnits, inStock: endedInStock(closing), season });
    const forecast = dailyForecast(estimate, season, businessDate, FORECAST_DAYS);
    const openPos = (openLines.get(product.id) ?? []).map((line) => ({ line, arrival: expectedArrival(line, businessDate) }));
    const arrivals = openPos.map((o) => ({ date: o.arrival.date, qty: o.line.qty }));
    const suppliers = termsByProduct.get(product.id) ?? [];
    const recommendation = recommendReorder({
      businessDate,
      onHand: product.onHand,
      unitPrice: product.unitPrice,
      forecast,
      weeklyStdDev: estimate.weeklyStdDev,
      arrivals,
      suppliers,
      serviceLevel: settings.serviceLevel,
      reviewDays: settings.reviewDays,
    });
    const projection = projectStock(product.onHand, businessDate, forecast, arrivals);
    const unitCost = recommendation.chosen.unitCost;
    const alerts = !product.isActive ? [] : productAlerts({
      businessDate,
      onHand: product.onHand,
      unitPrice: product.unitPrice,
      unitCost,
      forecast,
      projection,
      recommendation,
      openPos,
      reviewDays: settings.reviewDays,
      excessDays: settings.excessDays,
      carryingCostRate: settings.carryingCostRate,
    });
    return {
      product,
      season,
      estimate,
      forecast,
      projection,
      coverDays: daysOfCover(product.onHand, forecast),
      openPos,
      suppliers,
      recommendation,
      alerts,
      unitCost,
    };
  });

  const ranked: RankedAlert[] = rankAlerts(
    products.flatMap((p) =>
      p.alerts.map((alert) => ({
        sku: p.product.sku,
        name: p.product.name,
        category: p.product.category,
        alert,
        recommendation: p.recommendation,
      })),
    ),
  );

  return {
    businessDate,
    /** The planning settings this analysis used (shown in labels such as "Stock beyond 120 days"). */
    settings,
    products,
    bySku: new Map(products.map((p) => [p.product.sku, p])),
    ranked,
    totals: alertTotals(ranked.map((r) => r.alert), businessDate),
    lateSuppliers: lateSuppliers(data, businessDate),
    /** Measured reliability per supplier code (on-time rate, real lead time), for the supplier comparison. */
    supplierStats: new Map(data.suppliers.map((sup) => [sup.code, sup])),
  };
}

export type InventoryAnalysis = ReturnType<typeof analyzeInventory>;

/** Suppliers with overdue open POs, worst first, with their measured on-time rate. */
function lateSuppliers(data: InventoryData, businessDate: string) {
  const bySupplier = new Map<number, { poNumbers: string[]; maxDaysLate: number; units: number }>();
  for (const po of data.purchaseOrders) {
    if (po.status !== "open") continue;
    const daysLate = daysBetween(po.expectedAt, businessDate);
    if (daysLate <= 0) continue;
    const entry = bySupplier.get(po.supplierId) ?? { poNumbers: [], maxDaysLate: 0, units: 0 };
    entry.poNumbers.push(po.poNumber);
    entry.maxDaysLate = Math.max(entry.maxDaysLate, daysLate);
    entry.units += po.lines.reduce((s, l) => s + l.qty, 0);
    bySupplier.set(po.supplierId, entry);
  }
  return [...bySupplier.entries()]
    .map(([supplierId, late]) => {
      const s = data.suppliers.find((x) => x.id === supplierId)!;
      return { code: s.code, name: s.name, onTimeRate: s.onTimeRate, ...late };
    })
    .sort((a, b) => b.maxDaysLate - a.maxDaysLate);
}
