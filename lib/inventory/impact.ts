// What a set of planning settings means in numbers: the headline figures of an analysis. Settings compares the
// current analysis with one run on the draft settings, so the admin sees the effect before saving.
import type { InventoryAnalysis } from "./analyze";

export type PlanningSettings = { serviceLevel: number; reviewDays: number; excessDays: number };

export function impactSummary(a: InventoryAnalysis) {
  const orderNow = a.products.filter((p) => p.product.isActive && p.recommendation.status === "order_now");
  return {
    alerts: a.ranked.length,
    usdAtRisk: a.totals.usdAtRisk,
    stockoutsNext30Days: a.totals.stockoutsNext30Days,
    cashInExcess: a.totals.cashInExcess,
    ordersToPlaceNow: orderNow.length,
    orderValueNow: orderNow.reduce((s, p) => s + p.recommendation.chosen.orderCost, 0),
  };
}

export type ImpactSummary = ReturnType<typeof impactSummary>;
