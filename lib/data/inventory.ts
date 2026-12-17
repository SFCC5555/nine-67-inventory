// Loads everything the inventory logic needs, with the signed-in user's session (RLS applies), and runs the
// analysis. React cache() makes it once per request, however many components ask for it.
import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { cache } from "react";
import { analyzeInventory, type InventoryData } from "@/lib/inventory/analyze";
import { createClient } from "@/lib/supabase/server";

type Row = Record<string, unknown>;

/** Reads every row of a query, 1,000 at a time (the API's page limit). */
async function fetchAll(query: (from: number, to: number) => PromiseLike<{ data: Row[] | null; error: { message: string } | null }>) {
  const rows: Row[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await query(from, from + 999);
    if (error) throw new Error(error.message);
    rows.push(...(data ?? []));
    if (!data || data.length < 1000) return rows;
  }
}

const num = (v: unknown) => Number(v);
const numOrNull = (v: unknown) => (v === null || v === undefined ? null : Number(v));
const str = (v: unknown) => String(v);

export async function loadInventoryData(supabase: SupabaseClient): Promise<InventoryData> {
  const [settings, products, inventory, sales, suppliers, supplierProducts, purchaseOrders] = await Promise.all([
    supabase.from("settings").select("business_date, service_level, review_period_days, excess_cover_days, carrying_cost_rate").single(),
    fetchAll((a, b) => supabase.from("products").select("id, sku, name, category, unit_price, is_active").order("id").range(a, b)),
    fetchAll((a, b) => supabase.from("inventory").select("product_id, on_hand").order("product_id").range(a, b)),
    fetchAll((a, b) => supabase.from("v_daily_sales").select("product_id, first_day, units").order("product_id").range(a, b)),
    fetchAll((a, b) =>
      supabase
        .from("v_supplier_performance")
        .select("supplier_id, code, name, city, country, quoted_lead_time_days, received_orders, on_time_rate, avg_actual_lead_time_days, avg_delay_days_when_late")
        .order("supplier_id")
        .range(a, b),
    ),
    fetchAll((a, b) =>
      supabase.from("supplier_products").select("product_id, supplier_id, unit_cost, moq, case_pack, is_primary").order("product_id").range(a, b),
    ),
    fetchAll((a, b) =>
      supabase
        .from("purchase_orders")
        .select("po_number, supplier_id, status, ordered_at, expected_at, received_at, purchase_order_lines(product_id, qty)")
        .order("id")
        .range(a, b),
    ),
  ]);
  if (settings.error) throw new Error(`Could not load settings: ${settings.error.message}`);

  const onHand = new Map(inventory.map((r) => [num(r.product_id), num(r.on_hand)]));
  const unitsByProduct = new Map(sales.map((r) => [num(r.product_id), (r.units as number[]).map(Number)]));
  const s = settings.data;

  return {
    businessDate: str(s.business_date),
    settings: {
      serviceLevel: num(s.service_level),
      reviewDays: num(s.review_period_days),
      excessDays: num(s.excess_cover_days),
      carryingCostRate: num(s.carrying_cost_rate),
    },
    // The view always starts the history 365 days before the business date.
    historyStart: sales.length > 0 ? str(sales[0].first_day) : str(s.business_date),
    products: products.map((r) => ({
      id: num(r.id),
      sku: str(r.sku),
      name: str(r.name),
      category: str(r.category),
      unitPrice: num(r.unit_price),
      isActive: Boolean(r.is_active),
      onHand: onHand.get(num(r.id)) ?? 0,
      dailyUnits: unitsByProduct.get(num(r.id)) ?? [],
    })),
    suppliers: suppliers.map((r) => ({
      id: num(r.supplier_id),
      code: str(r.code),
      name: str(r.name),
      city: str(r.city),
      country: str(r.country),
      quotedLeadTimeDays: num(r.quoted_lead_time_days),
      avgActualLeadTimeDays: numOrNull(r.avg_actual_lead_time_days),
      receivedOrders: num(r.received_orders),
      onTimeRate: numOrNull(r.on_time_rate),
      avgDelayDaysWhenLate: numOrNull(r.avg_delay_days_when_late),
    })),
    supplierProducts: supplierProducts.map((r) => ({
      productId: num(r.product_id),
      supplierId: num(r.supplier_id),
      unitCost: num(r.unit_cost),
      moq: num(r.moq),
      casePack: num(r.case_pack),
      isPrimary: Boolean(r.is_primary),
    })),
    purchaseOrders: purchaseOrders.map((r) => ({
      poNumber: str(r.po_number),
      supplierId: num(r.supplier_id),
      status: str(r.status) as "open" | "received" | "cancelled",
      orderedAt: str(r.ordered_at),
      expectedAt: str(r.expected_at),
      receivedAt: r.received_at === null ? null : str(r.received_at),
      lines: ((r.purchase_order_lines as Row[]) ?? []).map((l) => ({ productId: num(l.product_id), qty: num(l.qty) })),
    })),
  };
}

/** The raw data (once per request): the analysis and the Analytics value both start from it. */
export const getInventoryData = cache(async () => loadInventoryData(await createClient()));

/** The analysis every ops screen reads (once per request). */
export const getInventoryAnalysis = cache(async () => analyzeInventory(await getInventoryData()));

export type InventoryAnalysisResult = Awaited<ReturnType<typeof getInventoryAnalysis>>;
