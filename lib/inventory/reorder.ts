// Reorder recommendation for one product: whether to order, how much, from which supplier, and the trade-off.

import { addDays, daysBetween } from "@/lib/dates";
import { projectStock } from "./projection";
import { safetyStock } from "./safety-stock";

/** Received orders needed before a supplier's real lead time replaces the quoted one. */
export const MIN_ORDERS_FOR_HISTORY = 3;
/** Lead time assumed for a product with no supplier at all, so a quantity can still be suggested. */
export const NO_SUPPLIER_LEAD_TIME_DAYS = 30;

export type SupplierTerms = {
  supplierCode: string;
  supplierName: string;
  unitCost: number;
  moq: number;
  casePack: number;
  isPrimary: boolean;
  quotedLeadTimeDays: number;
  /** From v_supplier_performance: average days from order to receipt, and how many orders that's based on. */
  avgActualLeadTimeDays: number | null;
  receivedOrders: number;
};

export type ReorderInput = {
  businessDate: string;
  onHand: number;
  unitPrice: number;
  /** Expected units per day from the business date; must cover at least the longest lead time + review period. */
  forecast: number[];
  weeklyStdDev: number;
  /** Open POs with their expected arrival (expectedArrival). */
  arrivals: { date: string; qty: number }[];
  suppliers: SupplierTerms[];
  serviceLevel: number;
  reviewDays: number;
};

export type SupplierOption = {
  supplierCode: string;
  supplierName: string;
  isPrimary: boolean;
  unitCost: number;
  leadTimeDays: number;
  leadTimeSource: "history" | "quoted" | "assumed";
  arrivesOn: string;
  safetyStock: number;
  /** Units needed before supplier rules; then raised to MOQ and rounded up to the case pack. */
  rawNeed: number;
  qty: number;
  orderCost: number;
};

export type Recommendation = {
  /**
   * order_now: order today. order_later: not yet, order by `orderBy`. on_order: it's time, but open POs already
   * cover the need (it may still be out of stock until they arrive). no_need: fine for the whole horizon.
   */
  status: "order_now" | "order_later" | "on_order" | "no_need";
  /** Last day to order from the chosen supplier and keep the safety stock; null if not needed within the horizon. */
  orderBy: string | null;
  /** Projected stock-out with current stock and open POs only. */
  stockoutDate: string | null;
  chosen: SupplierOption;
  why: "primary_in_time" | "cheapest_in_time" | "fastest_but_late" | "no_stockout";
  options: SupplierOption[];
  flags: { noPrimary: boolean; noSupplier: boolean };
  /** Compared with the primary when another supplier is chosen. */
  tradeOff: { versus: string; extraCost: number; daysSooner: number; unitsSaved: number; marginProtected: number } | null;
};

/** Raise to the minimum order, then round up to whole cases. */
export function roundToSupplierRules(units: number, moq: number, casePack: number): number {
  if (units <= 0) return 0;
  const atLeastMoq = Math.max(Math.ceil(units), moq);
  return Math.ceil(atLeastMoq / casePack) * casePack;
}

const sumDays = (values: number[], days: number) => values.slice(0, days).reduce((s, v) => s + v, 0);

/** Lead time we expect from a supplier: its real average once it has enough history, else what it quoted. */
export function expectedLeadTime(terms: SupplierTerms | null): { days: number; source: SupplierOption["leadTimeSource"] } {
  if (terms === null) return { days: NO_SUPPLIER_LEAD_TIME_DAYS, source: "assumed" };
  const fromHistory = terms.avgActualLeadTimeDays !== null && terms.receivedOrders >= MIN_ORDERS_FOR_HISTORY;
  return fromHistory
    ? { days: Math.round(terms.avgActualLeadTimeDays!), source: "history" }
    : { days: terms.quotedLeadTimeDays, source: "quoted" };
}

function buildOption(input: ReorderInput, terms: SupplierTerms | null): SupplierOption {
  const { days: leadTimeDays, source: leadTimeSource } = expectedLeadTime(terms);
  const arrivesOn = addDays(input.businessDate, leadTimeDays);
  const ss = safetyStock(input.serviceLevel, input.weeklyStdDev, leadTimeDays);

  // Cover demand until this order arrives plus one review period, keep the safety stock, minus what we have
  // and what's already coming in that window.
  const window = leadTimeDays + input.reviewDays;
  const windowEnd = addDays(input.businessDate, window);
  const inbound = input.arrivals.filter((a) => a.date < windowEnd).reduce((s, a) => s + a.qty, 0);
  const rawNeed = sumDays(input.forecast, window) + ss - input.onHand - inbound;
  const qty = terms === null ? Math.max(0, Math.ceil(rawNeed)) : roundToSupplierRules(rawNeed, terms.moq, terms.casePack);

  return {
    supplierCode: terms?.supplierCode ?? "",
    supplierName: terms?.supplierName ?? "",
    isPrimary: terms?.isPrimary ?? false,
    unitCost: terms?.unitCost ?? 0,
    leadTimeDays,
    leadTimeSource,
    arrivesOn,
    safetyStock: ss,
    rawNeed,
    qty,
    orderCost: qty * (terms?.unitCost ?? 0),
  };
}

export function recommendReorder(input: ReorderInput): Recommendation {
  const base = projectStock(input.onHand, input.businessDate, input.forecast, input.arrivals);
  const stockoutDate = base.stockoutDate;
  const noSupplier = input.suppliers.length === 0;
  const primaryTerms = input.suppliers.find((s) => s.isPrimary) ?? null;

  let options = noSupplier ? [buildOption(input, null)] : input.suppliers.map((s) => buildOption(input, s));
  const primary = options.find((o) => o.isPrimary) ?? null;
  const inTime = (o: SupplierOption) => stockoutDate === null || o.arrivesOn <= stockoutDate;

  // Primary if it arrives in time; else the cheapest that does; else the fastest (fewest days out of stock).
  let chosen: SupplierOption;
  let why: Recommendation["why"];
  const cheapestInTime = options.filter(inTime).sort((x, y) => x.unitCost - y.unitCost || x.leadTimeDays - y.leadTimeDays)[0];
  if (stockoutDate === null) {
    chosen = primary ?? cheapestInTime;
    why = "no_stockout";
  } else if (primary && inTime(primary)) {
    chosen = primary;
    why = "primary_in_time";
  } else if (cheapestInTime) {
    chosen = cheapestInTime;
    why = "cheapest_in_time";
  } else {
    chosen = [...options].sort((x, y) => x.leadTimeDays - y.leadTimeDays || x.unitCost - y.unitCost)[0];
    why = "fastest_but_late";
  }

  // When to order: the first day stock (with open POs) would run out or dip below the safety stock, minus the
  // lead time. Ordering later than that means the order lands too late.
  const belowSafety = base.days.find((d) => d.lost > 0.5 || d.closing < chosen.safetyStock);
  const orderBy = belowSafety ? addDays(belowSafety.date, -chosen.leadTimeDays) : null;
  const status: Recommendation["status"] =
    orderBy === null ? "no_need" : orderBy > input.businessDate ? "order_later" : chosen.qty > 0 ? "order_now" : "on_order";

  // Ordering later: quantity, cost and arrival are for an order placed on the order-by date, from the stock
  // projected for that morning and the POs still to come. Computed as of today they'd be wrong (often 0 units,
  // because today's stock and POs cover the near term).
  if (status === "order_later" && orderBy) {
    const k = daysBetween(input.businessDate, orderBy);
    const later: ReorderInput = {
      ...input,
      businessDate: orderBy,
      onHand: Math.max(0, base.days[k - 1]?.closing ?? input.onHand),
      forecast: input.forecast.slice(k),
      arrivals: input.arrivals.filter((a) => a.date >= orderBy),
    };
    const code = chosen.supplierCode;
    options = noSupplier ? [buildOption(later, null)] : input.suppliers.map((s) => buildOption(later, s));
    chosen = options.find((o) => o.supplierCode === code) ?? options[0];
  }
  const primaryFinal = options.find((o) => o.isPrimary) ?? null;

  // Units lost while waiting for the primary that the chosen supplier's earlier delivery would have covered.
  const unitsSavedVersus = (slower: SupplierOption) =>
    base.days.filter((d) => d.date >= chosen.arrivesOn && d.date < slower.arrivesOn).reduce((s, d) => s + d.lost, 0);

  const tradeOff =
    primaryFinal && chosen.supplierCode !== primaryFinal.supplierCode
      ? {
          versus: primaryFinal.supplierName,
          extraCost: (chosen.unitCost - primaryFinal.unitCost) * chosen.qty,
          daysSooner: daysBetween(chosen.arrivesOn, primaryFinal.arrivesOn),
          unitsSaved: unitsSavedVersus(primaryFinal),
          marginProtected: unitsSavedVersus(primaryFinal) * (input.unitPrice - chosen.unitCost),
        }
      : null;

  return {
    status,
    orderBy,
    stockoutDate,
    chosen,
    why,
    options,
    flags: { noPrimary: !noSupplier && primaryTerms === null, noSupplier },
    tradeOff,
  };
}
