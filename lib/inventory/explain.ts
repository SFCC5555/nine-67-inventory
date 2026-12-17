// One short line per alert and per recommendation, written by code from the computed numbers (never by the LLM),
// so the list reads at a glance and every figure matches the detail page.
import { formatAhead, formatDay } from "@/lib/dates";
import { formatCount, formatDays, formatUsd } from "@/lib/format";
import type { Alert } from "./priority";
import type { Recommendation } from "./reorder";

export const REASON_LABEL: Record<Alert["reason"], string> = {
  stockout: "Stock-out",
  excess: "Excess stock",
  late_po: "Late supplier",
};

export function alertLine(alert: Alert, businessDate: string): string {
  switch (alert.reason) {
    case "stockout": {
      const when = alert.stockoutDate <= businessDate ? "Out of stock now" : `Runs out ${formatAhead(alert.stockoutDate, businessDate)}`;
      return `${when} · about ${formatCount(alert.lostUnits)} units of sales lost before a new order can arrive`;
    }
    case "excess":
      return `${Number.isFinite(alert.coverDays) ? formatDays(alert.coverDays) : "No sales expected"} of stock · ${formatUsd(alert.excessValue, { compact: true })} of cash tied up`;
    case "late_po":
      return `${alert.poNumber} is ${formatDays(alert.daysLate)} late · now expected ${formatDay(alert.expectedNow, { year: false })}`;
  }
}

/** What to do about it, from the reorder recommendation (excess has its own advice). */
export function actionLine(alert: Alert, rec: Recommendation, businessDate: string): string {
  if (alert.reason === "excess") {
    return alert.onOrderUnits > 0
      ? `Don't reorder; consider reducing the ${formatCount(alert.onOrderUnits)} units on order`
      : "Don't reorder; consider a promotion or moving it to another channel";
  }
  return recommendationLine(rec, businessDate);
}

/** The reorder recommendation as one instruction (used with or without an alert). */
export function recommendationLine(rec: Recommendation, businessDate: string): string {
  const { chosen } = rec;
  switch (rec.status) {
    case "order_now":
      return `Order ${formatCount(chosen.qty)} from ${chosen.supplierName} today · arrives ${formatAhead(chosen.arrivesOn, businessDate)}`;
    case "order_later":
      return rec.orderBy
        ? `Order ${formatCount(chosen.qty)} from ${chosen.supplierName} by ${formatAhead(rec.orderBy, businessDate)}`
        : "No order needed yet";
    case "on_order":
      return "Already on order · follow up with the supplier on the delivery date";
    case "no_need":
      return rec.orderBy && rec.orderBy <= businessDate ? "Review the order" : "No order needed";
  }
}

/** Why this supplier, in one sentence. */
export function whyLine(rec: Recommendation): string {
  const { chosen } = rec;
  if (rec.flags.noSupplier) return "No supplier is set up for this product; the quantity assumes a 30-day lead time.";
  switch (rec.why) {
    case "no_stockout":
      return chosen.isPrimary
        ? `${chosen.supplierName} is the primary supplier, and stock lasts until a new order would arrive.`
        : `${chosen.supplierName} is the cheapest option, and stock lasts until a new order would arrive.`;
    case "primary_in_time":
      return `${chosen.supplierName} is the primary supplier and arrives before stock runs out.`;
    case "cheapest_in_time":
      return `The primary supplier would arrive after stock runs out; ${chosen.supplierName} is the cheapest that arrives in time.`;
    case "fastest_but_late":
      return `No supplier arrives before stock runs out; ${chosen.supplierName} is the fastest, so the gap is shortest.`;
  }
}

/** The trade-off against the primary supplier when another one is chosen; null when the primary is chosen. */
export function tradeOffLine(rec: Recommendation): string | null {
  const t = rec.tradeOff;
  if (!t) return null;
  const cost = t.extraCost >= 0 ? `costs ${formatUsd(t.extraCost)} more` : `saves ${formatUsd(-t.extraCost)}`;
  const protectedPart =
    t.unitsSaved > 0.5
      ? ` and protects about ${formatUsd(t.marginProtected, { compact: true })} of margin (${formatCount(t.unitsSaved)} units)`
      : "";
  return `Versus ${t.versus}: arrives ${formatDays(t.daysSooner)} sooner, ${cost}${protectedPart}.`;
}

export const LEAD_TIME_SOURCE: Record<Recommendation["chosen"]["leadTimeSource"], string> = {
  history: "measured from past orders",
  quoted: "as quoted by the supplier",
  assumed: "assumed",
};

export type ProductStatus = Alert["reason"] | "healthy" | "inactive";

/** A product's headline status (its most urgent alert) and its dollars at risk (stock-out + excess, no double count). */
export function productStatus(alerts: Alert[], isActive = true): { status: ProductStatus; usdAtRisk: number } {
  if (!isActive) return { status: "inactive", usdAtRisk: 0 };
  const order: Alert["reason"][] = ["stockout", "late_po", "excess"];
  const status = order.find((r) => alerts.some((a) => a.reason === r)) ?? "healthy";
  const usdAtRisk = alerts.filter((a) => a.reason !== "late_po").reduce((s, a) => s + a.usdAtRisk, 0);
  return { status, usdAtRisk };
}
