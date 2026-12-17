"use server";
// Demo checkout (public, no payment). The database function does the real work in one transaction: prices from the
// database, never oversells, idempotent by key (a double click is one order). Because anyone can call this, it also
// caps each product at MAX_PER_PRODUCT units and slows down bursts: at most ORDERS_PER_MINUTE orders a minute across
// the whole store, so a script can't drain the demo's stock.
import { refresh } from "next/cache";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/server";

const MAX_PER_PRODUCT = 10;
const ORDERS_PER_MINUTE = 20;

const input = z.object({
  lines: z
    .array(z.object({ sku: z.string().trim().min(1).max(40), qty: z.number().int().min(1).max(MAX_PER_PRODUCT) }))
    .min(1)
    .max(20),
  key: z.uuid(),
});

export type OrderResult =
  | { ok: true; orderId: number; total: number; skus: string[] }
  | { ok: false; error: string; sku?: string };

export async function placeOrder(raw: z.input<typeof input>): Promise<OrderResult> {
  const parsed = input.safeParse(raw);
  if (!parsed.success) return { ok: false, error: `Each product can be ordered up to ${MAX_PER_PRODUCT} units.` };
  const { lines, key } = parsed.data;
  const supabase = createAdminClient();

  const since = new Date(Date.now() - 60_000).toISOString();
  const { count } = await supabase.from("store_orders").select("id", { count: "exact", head: true }).gte("created_at", since);
  if ((count ?? 0) >= ORDERS_PER_MINUTE) return { ok: false, error: "The demo store is busy. Try again in a minute." };

  const skus = [...new Set(lines.map((l) => l.sku))];
  const { data: products } = await supabase.from("products").select("id, sku, name").in("sku", skus).eq("is_active", true);
  const bySku = new Map((products ?? []).map((p) => [p.sku as string, p]));
  const missing = skus.find((s) => !bySku.has(s));
  if (missing) return { ok: false, error: "A product in your bag is no longer available. Remove it and try again.", sku: missing };

  const { data, error } = await supabase.rpc("place_store_order", {
    p_idempotency_key: key,
    p_lines: lines.map((l) => ({ product_id: bySku.get(l.sku)!.id, qty: l.qty })),
  });
  if (error) {
    if (error.message === "insufficient_stock") {
      const sku = typeof error.details === "string" ? error.details : undefined;
      const name = sku ? bySku.get(sku)?.name : undefined;
      return { ok: false, error: `Not enough stock${name ? ` of ${name}` : ""} for that quantity. Lower it and try again.`, sku };
    }
    return { ok: false, error: "The order could not be placed. Try again." };
  }

  // A sale changes stock and demand: the stored Analytics value is recomputed on the next visit.
  await supabase.from("value_snapshots").delete().eq("id", 1);
  refresh();
  const r = data as { order_id: number; total: number };
  return { ok: true, orderId: Number(r.order_id), total: Number(r.total), skus };
}
