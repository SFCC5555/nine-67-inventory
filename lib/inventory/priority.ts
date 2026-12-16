// Alerts for the Today screen, each with the money at stake so the list can be ranked by USD.

import { addDays } from "@/lib/dates";
import type { ExpectedArrival, OpenPoLine, Projection } from "./projection";
import type { Recommendation } from "./reorder";

export type StockoutAlert = {
  reason: "stockout";
  usdAtRisk: number;
  stockoutDate: string;
  /** Units customers would want but not get within the window, and on how many days. */
  lostUnits: number;
  daysOut: number;
  windowDays: number;
};

export type ExcessAlert = {
  reason: "excess";
  /** Yearly carrying cost of the stock beyond the threshold. */
  usdAtRisk: number;
  coverDays: number;
  excessUnits: number;
  /** Cash tied up in that extra stock, at cost. */
  excessValue: number;
  /** Units on open POs, which would add to the excess (a reason to reduce or delay them). */
  onOrderUnits: number;
};

export type LatePoAlert = {
  reason: "late_po";
  /** Margin lost while waiting for this PO (already part of the stock-out alert, so not added to totals). */
  usdAtRisk: number;
  poNumber: string;
  supplierCode: string;
  daysLate: number;
  expectedNow: string;
  lostUnitsWhileWaiting: number;
};

export type Alert = StockoutAlert | ExcessAlert | LatePoAlert;

export type AlertInput = {
  businessDate: string;
  onHand: number;
  unitPrice: number;
  /** Cost used for margin and stock value: the chosen supplier's, or an estimate when there's none. */
  unitCost: number;
  /** Forecast from the business date (at least excessDays long). */
  forecast: number[];
  /** Projection with current stock and open POs only (the "do nothing" scenario). */
  projection: Projection;
  recommendation: Recommendation;
  openPos: { line: OpenPoLine; arrival: ExpectedArrival }[];
  reviewDays: number;
  excessDays: number;
  carryingCostRate: number;
};

const lostBetween = (projection: Projection, from: string, to: string) =>
  projection.days.filter((d) => d.date >= from && d.date < to).reduce((s, d) => s + d.lost, 0);

export function productAlerts(input: AlertInput): Alert[] {
  const alerts: Alert[] = [];
  const margin = Math.max(0, input.unitPrice - input.unitCost);

  // Stock-out: margin lost if nothing changes, until a new order could arrive plus one review period.
  const { projection, recommendation } = input;
  if (projection.stockoutDate) {
    const windowDays = recommendation.chosen.leadTimeDays + input.reviewDays;
    const window = projection.days.slice(0, windowDays);
    const lostUnits = window.reduce((s, d) => s + d.lost, 0);
    if (lostUnits > 0.5) {
      alerts.push({
        reason: "stockout",
        usdAtRisk: lostUnits * margin,
        stockoutDate: projection.stockoutDate,
        lostUnits,
        daysOut: window.filter((d) => d.lost > 0.5).length,
        windowDays,
      });
    }
  }

  // Excess: stock on hand beyond the threshold's worth of demand ties up cash and costs money to hold every year.
  // Open POs aren't counted (not paid for yet, can still be reduced); they're reported so the card can say so.
  const demandWithinThreshold = input.forecast.slice(0, input.excessDays).reduce((s, v) => s + v, 0);
  const excessUnits = input.onHand - demandWithinThreshold;
  if (excessUnits > 0.5) {
    const excessValue = excessUnits * input.unitCost;
    const dailyDemand = demandWithinThreshold / input.excessDays;
    alerts.push({
      reason: "excess",
      usdAtRisk: excessValue * input.carryingCostRate,
      coverDays: dailyDemand > 0 ? input.onHand / dailyDemand : Infinity,
      excessUnits,
      excessValue,
      onOrderUnits: input.openPos.reduce((s, p) => s + p.line.qty, 0),
    });
  }

  // Late POs: one alert each, with the margin lost while waiting for it.
  for (const { line, arrival } of input.openPos.filter((p) => p.arrival.isLate)) {
    const lostUnitsWhileWaiting = lostBetween(projection, input.businessDate, arrival.date);
    alerts.push({
      reason: "late_po",
      usdAtRisk: lostUnitsWhileWaiting * margin,
      poNumber: line.poNumber,
      supplierCode: line.supplierCode,
      daysLate: arrival.daysLate,
      expectedNow: arrival.date,
      lostUnitsWhileWaiting,
    });
  }
  return alerts;
}

/** Highest USD first; ties keep the most urgent reason first. */
export function rankAlerts<T extends { alert: Alert }>(rows: T[]): T[] {
  const order: Record<Alert["reason"], number> = { stockout: 0, late_po: 1, excess: 2 };
  return [...rows].sort((a, b) => b.alert.usdAtRisk - a.alert.usdAtRisk || order[a.alert.reason] - order[b.alert.reason]);
}

/** KPI strip totals. Late-PO money is already inside stock-outs, so it's counted, not added. */
export function alertTotals(alerts: Alert[], businessDate: string) {
  const in30Days = addDays(businessDate, 30);
  const stockouts = alerts.filter((a): a is StockoutAlert => a.reason === "stockout");
  const excess = alerts.filter((a): a is ExcessAlert => a.reason === "excess");
  return {
    usdAtRisk: [...stockouts, ...excess].reduce((s, a) => s + a.usdAtRisk, 0),
    stockoutsNext30Days: stockouts.filter((a) => a.stockoutDate < in30Days).length,
    cashInExcess: excess.reduce((s, a) => s + a.excessValue, 0),
    latePos: new Set(alerts.filter((a): a is LatePoAlert => a.reason === "late_po").map((a) => a.poNumber)).size,
  };
}
