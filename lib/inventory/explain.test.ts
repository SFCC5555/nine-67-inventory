import { describe, expect, it } from "vitest";
import { actionLine, alertLine, productStatus, recommendationLine, tradeOffLine, whyLine } from "./explain";
import type { Alert } from "./priority";
import type { Recommendation, SupplierOption } from "./reorder";

const TODAY = "2026-12-15";
const option: SupplierOption = {
  supplierCode: "S1", supplierName: "Carolina Home Goods", isPrimary: true, unitCost: 10, leadTimeDays: 12,
  leadTimeSource: "history", arrivesOn: "2026-12-27", safetyStock: 50, rawNeed: 1180, qty: 1200, orderCost: 12000,
};
const rec = (status: Recommendation["status"], orderBy: string | null = null): Recommendation => ({
  status, orderBy, stockoutDate: null, chosen: option, why: "primary_in_time", options: [option],
  flags: { noPrimary: false, noSupplier: false }, tradeOff: null,
});

describe("alertLine", () => {
  it("says when a product runs out and what that costs in units", () => {
    const alert: Alert = { reason: "stockout", usdAtRisk: 5250, stockoutDate: "2026-12-20", lostUnits: 350.4, daysOut: 35, windowDays: 40 };
    expect(alertLine(alert, TODAY)).toBe("Runs out Dec 20 · about 350 units of sales lost before a new order can arrive");
    expect(alertLine({ ...alert, stockoutDate: TODAY }, TODAY)).toMatch(/^Out of stock now/);
  });

  it("describes excess as days of stock and cash tied up", () => {
    const alert: Alert = { reason: "excess", usdAtRisk: 2000, coverDays: 200.2, excessUnits: 800, excessValue: 8000, onOrderUnits: 0 };
    expect(alertLine(alert, TODAY)).toBe("200 days of stock · $8K of cash tied up");
  });

  it("names the late PO and its new expected date", () => {
    const alert: Alert = { reason: "late_po", usdAtRisk: 300, poNumber: "PO-9", supplierCode: "S1", daysLate: 5, expectedNow: "2026-12-20", lostUnitsWhileWaiting: 20 };
    expect(alertLine(alert, TODAY)).toBe("PO-9 is 5 days late · now expected Dec 20");
  });
});

describe("actionLine", () => {
  const stockout: Alert = { reason: "stockout", usdAtRisk: 1, stockoutDate: "2026-12-20", lostUnits: 1, daysOut: 1, windowDays: 40 };

  it("turns the recommendation into one instruction", () => {
    expect(actionLine(stockout, rec("order_now"), TODAY)).toBe("Order 1,200 from Carolina Home Goods today · arrives Dec 27");
    expect(actionLine(stockout, rec("order_later", "2026-12-22"), TODAY)).toBe("Order 1,200 from Carolina Home Goods by Dec 22");
    expect(actionLine(stockout, rec("on_order"), TODAY)).toMatch(/^Already on order/);
  });

  it("phrases the recommendation on its own, without an alert", () => {
    expect(recommendationLine(rec("order_later", "2026-12-22"), TODAY)).toBe("Order 1,200 from Carolina Home Goods by Dec 22");
    expect(recommendationLine(rec("no_need"), TODAY)).toBe("No order needed");
  });

  it("advises against reordering excess stock", () => {
    const excess: Alert = { reason: "excess", usdAtRisk: 1, coverDays: 300, excessUnits: 10, excessValue: 100, onOrderUnits: 500 };
    expect(actionLine(excess, rec("no_need"), TODAY)).toBe("Don't reorder; consider reducing the 500 units on order");
    expect(actionLine({ ...excess, onOrderUnits: 0 }, rec("no_need"), TODAY)).toMatch(/promotion/);
  });
});

describe("whyLine and tradeOffLine", () => {
  it("explains a cheaper-in-time choice and its trade-off against the primary", () => {
    const fast: SupplierOption = { ...option, supplierCode: "S2", supplierName: "Sierra Norte", isPrimary: false, unitCost: 11, arrivesOn: "2026-12-22" };
    const r: Recommendation = {
      ...rec("order_now"), chosen: fast, why: "cheapest_in_time",
      tradeOff: { versus: "Carolina Home Goods", extraCost: 1200, daysSooner: 5, unitsSaved: 250, marginProtected: 3750 },
    };
    expect(whyLine(r)).toBe("The primary supplier would arrive after stock runs out; Sierra Norte is the cheapest that arrives in time.");
    expect(tradeOffLine(r)).toBe("Versus Carolina Home Goods: arrives 5 days sooner, costs $1,200 more and protects about $3.8K of margin (250 units).");
  });

  it("has no trade-off when the primary is chosen", () => {
    expect(whyLine(rec("order_now"))).toBe("Carolina Home Goods is the primary supplier and arrives before stock runs out.");
    expect(tradeOffLine(rec("order_now"))).toBeNull();
  });
});

describe("productStatus", () => {
  const stockout: Alert = { reason: "stockout", usdAtRisk: 500, stockoutDate: "2026-12-20", lostUnits: 1, daysOut: 1, windowDays: 40 };
  const late: Alert = { reason: "late_po", usdAtRisk: 300, poNumber: "PO-1", supplierCode: "S", daysLate: 3, expectedNow: "2026-12-20", lostUnitsWhileWaiting: 1 };
  const excess: Alert = { reason: "excess", usdAtRisk: 200, coverDays: 300, excessUnits: 10, excessValue: 100, onOrderUnits: 0 };

  it("picks the most urgent alert and doesn't count late-PO money twice", () => {
    expect(productStatus([excess, late, stockout])).toEqual({ status: "stockout", usdAtRisk: 700 });
    expect(productStatus([excess, late])).toEqual({ status: "late_po", usdAtRisk: 200 });
    expect(productStatus([])).toEqual({ status: "healthy", usdAtRisk: 0 });
    expect(productStatus([stockout], false)).toEqual({ status: "inactive", usdAtRisk: 0 });
  });
});
