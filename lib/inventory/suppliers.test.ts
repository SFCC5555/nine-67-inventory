import { describe, expect, it } from "vitest";
import { analyzeInventory } from "./analyze";
import { sampleAsInventoryData } from "./sample-inventory-data";
import { supplierOverview } from "./suppliers";

describe("supplierOverview on the sample data", () => {
  const data = sampleAsInventoryData();
  const analysis = analyzeInventory(data);
  const rows = supplierOverview(data, analysis);

  it("lists every supplier, least reliable first", () => {
    expect(rows).toHaveLength(data.suppliers.length);
    const rates = rows.map((r) => r.onTimeRate ?? 2);
    expect([...rates].sort((a, b) => a - b)).toEqual(rates);
  });

  it("matches Today's late deliveries: same suppliers, same late orders and units", () => {
    for (const late of analysis.lateSuppliers) {
      const row = rows.find((r) => r.code === late.code)!;
      expect(row.latePos).toBe(late.poNumbers.length);
      expect(row.maxDaysLate).toBe(late.maxDaysLate);
      expect(row.openPos.filter((po) => po.daysLate > 0).reduce((s, po) => s + po.units, 0)).toBe(late.units);
    }
    expect(rows.filter((r) => r.latePos > 0).length).toBe(analysis.lateSuppliers.length);
  });

  it("pushes a late order's expected date past today, and lists late orders first", () => {
    for (const r of rows) {
      for (const po of r.openPos.filter((p) => p.daysLate > 0)) expect(po.expectedNow > data.businessDate).toBe(true);
      const days = r.openPos.map((p) => p.daysLate);
      expect([...days].sort((a, b) => b - a)).toEqual(days);
    }
  });

  it("measures the gap between real and quoted lead time, and sums risk only where it is primary", () => {
    const withHistory = rows.find((r) => r.realLeadTimeDays !== null)!;
    expect(withHistory.leadTimeGapDays).toBeCloseTo(withHistory.realLeadTimeDays! - withHistory.quotedLeadTimeDays, 1);
    for (const r of rows) {
      expect(r.usdAtRisk).toBeCloseTo(r.products.filter((p) => p.isPrimary).reduce((s, p) => s + p.usdAtRisk, 0), 6);
      expect(r.products.length).toBe(data.supplierProducts.filter((sp) => sp.supplierId === data.suppliers.find((s) => s.code === r.code)!.id).length);
    }
  });
});
