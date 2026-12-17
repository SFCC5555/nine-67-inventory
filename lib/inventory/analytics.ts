// Business value of the app, from the same data the screens use:
// - backtest: last 12 months, would the app have seen each real stock-out coming in time?
// - projection: next 90 days, following the app vs the client's spreadsheet process, on our forecast;
// - ROI: section 1 formula. Headline = projection annualized (conservative); upside = backtest's preventable margin.
// Pure (no database), like analyzeInventory.
import { addDays, daysBetween } from "@/lib/dates";
import type { InventoryAnalysis, InventoryData } from "./analyze";
import { backtestProduct, backtestSummary, type PastPoLine, type StockoutEpisode } from "./backtest";
import { expectedLeadTime } from "./reorder";
import { LOOKAHEAD_DAYS, SIMULATION_DAYS, simulateApp, simulateSpreadsheet, type SimulationInput } from "./simulation";
import { endedInStock, rebuildClosingStock } from "./stock-history";

export const BACKTEST_DAYS = 365;

export type BacktestRow = StockoutEpisode & { sku: string; name: string; category: string };

export function analyzeValue(data: InventoryData, analysis: InventoryAnalysis) {
  const { businessDate } = data;
  const days = daysBetween(data.historyStart, businessDate);
  const dates = Array.from({ length: days }, (_, i) => addDays(data.historyStart, i));
  const backtestFrom = addDays(businessDate, -BACKTEST_DAYS);
  const supplierById = new Map(data.suppliers.map((s) => [s.id, s]));

  // Every PO line per product (any status but cancelled), and receipts per day to rebuild past stock.
  const poLines = new Map<number, PastPoLine[]>();
  const receipts = new Map<number, number[]>();
  for (const po of data.purchaseOrders) {
    if (po.status === "cancelled") continue;
    const supplier = supplierById.get(po.supplierId);
    for (const line of po.lines) {
      const entry: PastPoLine = {
        poNumber: po.poNumber,
        supplierCode: supplier?.code ?? "?",
        orderedAt: po.orderedAt,
        expectedAt: po.expectedAt,
        receivedAt: po.receivedAt,
        qty: line.qty,
        supplierAvgDelayDays: supplier?.avgDelayDaysWhenLate ?? null,
      };
      poLines.set(line.productId, [...(poLines.get(line.productId) ?? []), entry]);
      const i = po.receivedAt ? daysBetween(data.historyStart, po.receivedAt) : -1;
      if (po.status === "received" && i >= 0 && i < days) {
        const row = receipts.get(line.productId) ?? new Array<number>(days).fill(0);
        row[i] += line.qty;
        receipts.set(line.productId, row);
      }
    }
  }

  const backtest: BacktestRow[] = [];
  const app = { lostMargin: 0, avgInventoryValue: 0 };
  const spreadsheet = { lostMargin: 0, avgInventoryValue: 0 };

  for (const p of analysis.products) {
    if (!p.product.isActive) continue;
    const { product, suppliers } = p;
    const closing = rebuildClosingStock(product.onHand, product.dailyUnits, receipts.get(product.id) ?? new Array(days).fill(0));
    const episodes = backtestProduct({
      dates,
      unitsSold: product.dailyUnits,
      closing,
      inStock: endedInStock(closing),
      season: p.season,
      poLines: poLines.get(product.id) ?? [],
      unitPrice: product.unitPrice,
      unitCost: p.unitCost,
      fastestLeadTimeDays: suppliers.length ? Math.min(...suppliers.map((s) => expectedLeadTime(s).days)) : expectedLeadTime(null).days,
    });
    for (const e of episodes) {
      if (e.start >= backtestFrom) backtest.push({ ...e, sku: product.sku, name: product.name, category: product.category });
    }

    // No supplier: the app can't place an order either, so the comparison says nothing about this product.
    if (suppliers.length === 0) continue;
    const input: SimulationInput = {
      businessDate,
      onHand: product.onHand,
      // Our forecast is the only future we have with real data; the sample's hidden demand is checked in tests.
      demand: p.forecast.slice(0, SIMULATION_DAYS + LOOKAHEAD_DAYS),
      recentSales: product.dailyUnits.slice(-28),
      arrivals: p.openPos.map((o) => ({ date: o.arrival.date, qty: o.line.qty })),
      unitPrice: product.unitPrice,
      suppliers,
      weeklyStdDev: p.estimate.weeklyStdDev,
      serviceLevel: data.settings.serviceLevel,
      reviewDays: data.settings.reviewDays,
    };
    const a = simulateApp(input);
    const s = simulateSpreadsheet(input);
    app.lostMargin += a.lostMargin;
    app.avgInventoryValue += a.avgInventoryValue;
    spreadsheet.lostMargin += s.lostMargin;
    spreadsheet.avgInventoryValue += s.avgInventoryValue;
  }

  return {
    businessDate,
    backtest: { from: backtestFrom, summary: backtestSummary(backtest), episodes: backtest.sort((x, y) => y.lostMargin - x.lostMargin) },
    projection: { days: SIMULATION_DAYS, app, spreadsheet },
  };
}

export type ValueAnalysis = ReturnType<typeof analyzeValue>;
