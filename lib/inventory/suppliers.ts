// Supplier watch: for each supplier, measured reliability vs. what it quotes, its open purchase orders (late ones
// first, with the date we now expect them) and the products it supplies with their status and dollars at risk.
// Pure, from the same data and analysis as the other screens.
import { daysBetween } from "@/lib/dates";
import type { InventoryAnalysis, InventoryData } from "./analyze";
import { productStatus, type ProductStatus } from "./explain";
import { expectedArrival } from "./projection";

export type SupplierOpenPo = {
  poNumber: string;
  orderedAt: string;
  expectedAt: string;
  /** When we now expect it: the promised date, or pushed by the supplier's usual delay if overdue. */
  expectedNow: string;
  daysLate: number;
  units: number;
  lines: { sku: string; name: string; qty: number }[];
};

export type SupplierProduct = {
  sku: string;
  name: string;
  category: string;
  unitCost: number;
  moq: number;
  casePack: number;
  isPrimary: boolean;
  status: ProductStatus;
  usdAtRisk: number;
};

export type SupplierRow = {
  code: string;
  name: string;
  city: string;
  country: string;
  quotedLeadTimeDays: number;
  /** Average order → receipt from history; null without received orders. */
  realLeadTimeDays: number | null;
  /** Real − quoted (positive = slower than promised); null without history. */
  leadTimeGapDays: number | null;
  receivedOrders: number;
  onTimeRate: number | null;
  avgDelayDaysWhenLate: number | null;
  openPos: SupplierOpenPo[];
  latePos: number;
  maxDaysLate: number;
  unitsOnOrder: number;
  products: SupplierProduct[];
  primaryFor: number;
  /** Dollars at risk on the products where it is the primary supplier. */
  usdAtRisk: number;
};

export function supplierOverview(data: InventoryData, analysis: InventoryAnalysis): SupplierRow[] {
  const { businessDate } = data;
  const productById = new Map(data.products.map((p) => [p.id, p]));

  return data.suppliers
    .map((s): SupplierRow => {
      const openPos = data.purchaseOrders
        .filter((po) => po.supplierId === s.id && po.status === "open")
        .map((po): SupplierOpenPo => {
          const units = po.lines.reduce((sum, l) => sum + l.qty, 0);
          const arrival = expectedArrival(
            { poNumber: po.poNumber, supplierCode: s.code, expectedAt: po.expectedAt, qty: units, supplierAvgDelayDays: s.avgDelayDaysWhenLate },
            businessDate,
          );
          return {
            poNumber: po.poNumber,
            orderedAt: po.orderedAt,
            expectedAt: po.expectedAt,
            expectedNow: arrival.date,
            daysLate: Math.max(0, daysBetween(po.expectedAt, businessDate)),
            units,
            lines: po.lines.map((l) => {
              const p = productById.get(l.productId);
              return { sku: p?.sku ?? "?", name: p?.name ?? "Unknown product", qty: l.qty };
            }),
          };
        })
        .sort((a, b) => b.daysLate - a.daysLate || a.expectedAt.localeCompare(b.expectedAt));

      const products = data.supplierProducts
        .filter((sp) => sp.supplierId === s.id)
        .flatMap((sp): SupplierProduct[] => {
          const p = productById.get(sp.productId);
          const a = p && analysis.bySku.get(p.sku);
          if (!p || !a) return [];
          const { status, usdAtRisk } = productStatus(a.alerts, p.isActive);
          return [{ sku: p.sku, name: p.name, category: p.category, unitCost: sp.unitCost, moq: sp.moq, casePack: sp.casePack, isPrimary: sp.isPrimary, status, usdAtRisk }];
        })
        .sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary) || b.usdAtRisk - a.usdAtRisk || a.sku.localeCompare(b.sku));

      const late = openPos.filter((po) => po.daysLate > 0);
      return {
        code: s.code,
        name: s.name,
        city: s.city,
        country: s.country,
        quotedLeadTimeDays: s.quotedLeadTimeDays,
        realLeadTimeDays: s.avgActualLeadTimeDays,
        leadTimeGapDays: s.avgActualLeadTimeDays === null ? null : Math.round((s.avgActualLeadTimeDays - s.quotedLeadTimeDays) * 10) / 10,
        receivedOrders: s.receivedOrders,
        onTimeRate: s.onTimeRate,
        avgDelayDaysWhenLate: s.avgDelayDaysWhenLate,
        openPos,
        latePos: late.length,
        maxDaysLate: Math.max(0, ...late.map((po) => po.daysLate)),
        unitsOnOrder: openPos.reduce((sum, po) => sum + po.units, 0),
        products,
        primaryFor: products.filter((p) => p.isPrimary).length,
        usdAtRisk: products.filter((p) => p.isPrimary).reduce((sum, p) => sum + p.usdAtRisk, 0),
      };
    })
    // Least reliable first (no history last), then the most late orders.
    .sort((a, b) => (a.onTimeRate ?? 2) - (b.onTimeRate ?? 2) || b.latePos - a.latePos || a.name.localeCompare(b.name));
}
