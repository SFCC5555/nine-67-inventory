// Day-by-day stock projection: today's stock, minus forecast demand, plus purchase orders on the day they should
// arrive. Each day, receipts come in first, then sales (same order as the warehouse and the sample data).

import { addDays, daysBetween } from "@/lib/dates";

/** Delay assumed for a late PO when its supplier has never been late before (no history to go by). */
export const DEFAULT_LATE_DELAY_DAYS = 7;

export type OpenPoLine = {
  poNumber: string;
  supplierCode: string;
  expectedAt: string;
  qty: number;
  /** Supplier's average delay on past late deliveries (v_supplier_performance); null if never late. */
  supplierAvgDelayDays: number | null;
};

export type ExpectedArrival = { date: string; isLate: boolean; daysLate: number };

/**
 * When a PO will most likely arrive. On time if its date hasn't passed; if it's overdue, its expected date plus the
 * supplier's usual delay, and never earlier than tomorrow (it hasn't arrived today).
 */
export function expectedArrival(line: OpenPoLine, businessDate: string): ExpectedArrival {
  const daysLate = daysBetween(line.expectedAt, businessDate);
  if (daysLate <= 0) return { date: line.expectedAt, isLate: false, daysLate: 0 };
  const pushed = addDays(line.expectedAt, Math.round(line.supplierAvgDelayDays ?? DEFAULT_LATE_DELAY_DAYS));
  const tomorrow = addDays(businessDate, 1);
  return { date: pushed > tomorrow ? pushed : tomorrow, isLate: true, daysLate };
}

export type ProjectionDay = { date: string; received: number; demand: number; sold: number; lost: number; closing: number };

export type Projection = {
  days: ProjectionDay[];
  /** First day demand can't be fully met; null if never within the horizon. */
  stockoutDate: string | null;
  /** Units customers want but can't get over the horizon. */
  lostUnits: number;
};

/**
 * @param from first projected day (the business date: today's sales haven't happened yet)
 * @param forecast expected units for each day starting at `from`; its length is the horizon
 * @param arrivals units arriving and on which day (from expectedArrival)
 */
export function projectStock(onHand: number, from: string, forecast: number[], arrivals: { date: string; qty: number }[]): Projection {
  const receivedOn = new Map<string, number>();
  for (const a of arrivals) receivedOn.set(a.date, (receivedOn.get(a.date) ?? 0) + a.qty);

  let stock = onHand;
  let stockoutDate: string | null = null;
  let lostUnits = 0;
  const days = forecast.map((demand, i) => {
    const date = addDays(from, i);
    const received = receivedOn.get(date) ?? 0;
    stock += received;
    const sold = Math.min(stock, demand);
    const lost = demand - sold;
    stock -= sold;
    // A tiny shortfall from fractional forecasts is not a stock-out.
    if (lost > 0.5 && stockoutDate === null) stockoutDate = date;
    lostUnits += lost;
    return { date, received, demand, sold, lost, closing: stock };
  });
  return { days, stockoutDate, lostUnits };
}

/**
 * Days today's stock lasts on its own (no inbound), following the seasonal forecast. Fractional; equals the
 * horizon when the stock outlasts it.
 */
export function daysOfCover(onHand: number, forecast: number[]): number {
  let left = onHand;
  for (let i = 0; i < forecast.length; i++) {
    if (forecast[i] >= left) return i + (forecast[i] > 0 ? left / forecast[i] : 0);
    left -= forecast[i];
  }
  return forecast.length;
}
