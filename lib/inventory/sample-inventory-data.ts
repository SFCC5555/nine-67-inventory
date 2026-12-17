// The sample data shaped as the server loads it from Supabase. Shared by tests (analysis, agent tools); never
// imported by app code.
import { daysBetween } from "@/lib/dates";
import { generateSampleData } from "@/scripts/sample-data/generate";
import type { InventoryData } from "./analyze";

const round1 = (n: number) => Math.round(n * 10) / 10;
const avg = (xs: number[]) => (xs.length ? xs.reduce((s, v) => s + v, 0) / xs.length : null);

/** The sample data shaped as the server loads it from Supabase (supplier metrics rounded like the view). */
export function sampleAsInventoryData(): InventoryData {
  const data = generateSampleData();
  const productId = new Map(data.catalog.products.map((p, i) => [p.sku, i + 1]));
  const supplierId = new Map(data.catalog.suppliers.map((s, i) => [s.code, i + 1]));
  const received = data.inventory.purchaseOrders.filter((po) => po.receivedAt);
  return {
    businessDate: data.businessDate,
    settings: { serviceLevel: 0.95, reviewDays: 30, excessDays: 120, carryingCostRate: 0.25 },
    historyStart: data.demand.dates[0],
    products: data.catalog.products.map((p) => {
      const s = data.inventory.sales.get(p.sku)!;
      return {
        id: productId.get(p.sku)!,
        sku: p.sku,
        name: p.name,
        category: p.category,
        unitPrice: p.unitPrice,
        isActive: true,
        onHand: data.inventory.onHand.get(p.sku)!,
        dailyUnits: s.web.map((w, i) => w + s.retail[i]),
      };
    }),
    suppliers: data.catalog.suppliers.map((s) => {
      const mine = received.filter((po) => po.supplierCode === s.code);
      const leadTime = avg(mine.map((po) => daysBetween(po.orderedAt, po.receivedAt!)));
      const delays = mine.map((po) => daysBetween(po.expectedAt, po.receivedAt!)).filter((d) => d > 0);
      const delay = avg(delays);
      return {
        id: supplierId.get(s.code)!,
        code: s.code,
        name: s.name,
        city: s.city,
        country: s.country,
        quotedLeadTimeDays: s.quotedLeadTimeDays,
        avgActualLeadTimeDays: leadTime === null ? null : round1(leadTime),
        receivedOrders: mine.length,
        onTimeRate: mine.length ? (mine.length - delays.length) / mine.length : null,
        avgDelayDaysWhenLate: delay === null ? null : round1(delay),
      };
    }),
    supplierProducts: data.catalog.supplierProducts.map((sp) => ({
      productId: productId.get(sp.sku)!,
      supplierId: supplierId.get(sp.supplierCode)!,
      unitCost: sp.unitCost,
      moq: sp.moq,
      casePack: sp.casePack,
      isPrimary: sp.isPrimary,
    })),
    purchaseOrders: data.inventory.purchaseOrders.map((po) => ({
      poNumber: po.poNumber,
      supplierId: supplierId.get(po.supplierCode)!,
      status: po.status,
      orderedAt: po.orderedAt,
      expectedAt: po.expectedAt,
      receivedAt: po.receivedAt,
      lines: po.lines.map((l) => ({ productId: productId.get(l.sku)!, qty: l.qty })),
    })),
  };
}
