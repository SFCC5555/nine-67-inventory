// Next-90-days simulation of two ways to run purchasing on the same demand:
// - "spreadsheet": the client's current process (weekly review, 4-week average, no season, quoted lead times,
//   primary supplier only);
// - "app": following this app's recommendation every day.
// Orders arrive after the supplier's real lead time in both, because that's what actually happens.

import { addDays, weekday } from "@/lib/dates";
import { expectedLeadTime, recommendReorder, roundToSupplierRules, type SupplierTerms } from "./reorder";

export const SIMULATION_DAYS = 90;
/** How far ahead the app looks each simulated day: longer than any lead time + review period. */
export const LOOKAHEAD_DAYS = 180;

/** The spreadsheet rules, as described by the client: see scripts/sample-data/inventory.ts. */
export const SPREADSHEET = { reviewWeekday: 1, averageDays: 28, bufferDays: 14, orderCoverDays: 56 } as const;

export type SimulationInput = {
  businessDate: string;
  onHand: number;
  /** Demand for each day from the business date: at least SIMULATION_DAYS + LOOKAHEAD_DAYS long. */
  demand: number[];
  /** Last 28+ days of units sold before the business date (the spreadsheet's 4-week average). */
  recentSales: number[];
  arrivals: { date: string; qty: number }[];
  unitPrice: number;
  suppliers: SupplierTerms[];
  weeklyStdDev: number;
  serviceLevel: number;
  reviewDays: number;
};

export type SimulationResult = {
  lostUnits: number;
  lostMargin: number;
  /** Average stock value at cost over the period (what's tied up). */
  avgInventoryValue: number;
  endingStock: number;
  unitsOrdered: number;
};

type Policy = (day: number, state: { stock: number; onOrder: number; sold: number[]; arrivals: { date: string; qty: number }[] }) =>
  { qty: number; arrivesOn: string; unitCost: number } | null;

function run(input: SimulationInput, policy: Policy): SimulationResult {
  const arrivals = [...input.arrivals];
  const sold = [...input.recentSales];
  const primary = input.suppliers.find((s) => s.isPrimary) ?? input.suppliers[0];
  const costForValue = primary?.unitCost ?? 0;
  let stock = input.onHand;
  let lostUnits = 0;
  let lostMargin = 0;
  let valueSum = 0;
  let unitsOrdered = 0;

  for (let d = 0; d < SIMULATION_DAYS; d++) {
    const date = addDays(input.businessDate, d);
    const onOrder = arrivals.filter((a) => a.date >= date).reduce((s, a) => s + a.qty, 0);
    const order = policy(d, { stock, onOrder, sold, arrivals });
    if (order && order.qty > 0) {
      arrivals.push({ date: order.arrivesOn, qty: order.qty });
      unitsOrdered += order.qty;
    }
    stock += arrivals.filter((a) => a.date === date).reduce((s, a) => s + a.qty, 0);
    const demand = input.demand[d];
    const sale = Math.min(stock, demand);
    stock -= sale;
    sold.push(sale);
    lostUnits += demand - sale;
    // Same unit margin in both policies (primary's cost), so the comparison is only about lost sales.
    lostMargin += (demand - sale) * Math.max(0, input.unitPrice - costForValue);
    valueSum += stock * costForValue;
  }
  return { lostUnits, lostMargin, avgInventoryValue: valueSum / SIMULATION_DAYS, endingStock: stock, unitsOrdered };
}

/** The client's spreadsheet process. */
export function simulateSpreadsheet(input: SimulationInput): SimulationResult {
  const primary = input.suppliers.find((s) => s.isPrimary) ?? input.suppliers[0];
  return run(input, (d, { stock, onOrder, sold }) => {
    const date = addDays(input.businessDate, d);
    if (!primary || weekday(date) !== SPREADSHEET.reviewWeekday) return null;
    const recent = sold.slice(-SPREADSHEET.averageDays);
    const average = recent.reduce((s, v) => s + v, 0) / recent.length;
    // Reorder point with the quoted lead time; order a fixed number of days of the recent average.
    if (stock + onOrder >= average * (primary.quotedLeadTimeDays + SPREADSHEET.bufferDays)) return null;
    const qty = roundToSupplierRules(average * SPREADSHEET.orderCoverDays, primary.moq, primary.casePack);
    return { qty, arrivesOn: addDays(date, expectedLeadTime(primary).days), unitCost: primary.unitCost };
  });
}

/** Following the app's recommendation: order when it says "order now", from the supplier it picks. */
export function simulateApp(input: SimulationInput): SimulationResult {
  return run(input, (d, { stock, arrivals }) => {
    const date = addDays(input.businessDate, d);
    const rec = recommendReorder({
      businessDate: date,
      onHand: stock,
      unitPrice: input.unitPrice,
      forecast: input.demand.slice(d, d + LOOKAHEAD_DAYS),
      weeklyStdDev: input.weeklyStdDev,
      arrivals: arrivals.filter((a) => a.date >= date),
      suppliers: input.suppliers,
      serviceLevel: input.serviceLevel,
      reviewDays: input.reviewDays,
    });
    if (rec.status !== "order_now" || input.suppliers.length === 0) return null;
    return { qty: rec.chosen.qty, arrivesOn: rec.chosen.arrivesOn, unitCost: rec.chosen.unitCost };
  });
}
