// Data for the public demo store (9-shop). There is no session, so it reads with the secret key on the server and
// returns only what a shopper may see: name, category, price and an availability band. Never costs, suppliers or
// exact stock (only "N left" when it's low, like real stores do).
import "server-only";

import { cache } from "react";
import { connection } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";

export const LOW_STOCK = 10;

export type Availability = { band: "in_stock" | "low" | "out"; left: number | null };

export type ShopProduct = {
  sku: string;
  name: string;
  category: string;
  price: number;
  availability: Availability;
};

/** In stock / only N left / out of stock. Exact numbers are shown only when low. */
export function availability(onHand: number): Availability {
  if (onHand <= 0) return { band: "out", left: null };
  if (onHand <= LOW_STOCK) return { band: "low", left: onHand };
  return { band: "in_stock", left: null };
}

type Row = { sku: string; name: string; category: string; unit_price: number; inventory: { on_hand: number } | null };

const toProduct = (r: Row): ShopProduct => ({
  sku: r.sku,
  name: r.name,
  category: r.category,
  price: Number(r.unit_price),
  availability: availability(Number(r.inventory?.on_hand ?? 0)),
});

export type StockFilter = Availability["band"];
export type ShopFilters = { q: string; category: string | null; stock: StockFilter | null };

/** Reads ?q=, ?category= and ?stock= safely: unknown values are ignored. */
export function parseShopFilters(params: Record<string, string | string[] | undefined>, categories: string[]): ShopFilters {
  const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");
  const category = one(params.category);
  const stock = one(params.stock);
  return {
    q: one(params.q).trim().slice(0, 60),
    category: categories.includes(category) ? category : null,
    stock: stock === "in_stock" || stock === "low" || stock === "out" ? stock : null,
  };
}

/** Search (every word must appear in the name or SKU, any case), category and availability, combined. */
export function filterCatalog(products: ShopProduct[], f: ShopFilters): ShopProduct[] {
  const words = f.q.toLowerCase().split(/\s+/).filter(Boolean);
  return products.filter((p) => {
    if (f.category && p.category !== f.category) return false;
    if (f.stock && p.availability.band !== f.stock) return false;
    const text = `${p.name} ${p.sku}`.toLowerCase();
    return words.every((w) => text.includes(w));
  });
}

const BAND_ORDER = { in_stock: 0, low: 1, out: 2 } as const;

/** Active products, available first (like real stores), then by category and name. */
export const getCatalog = cache(async (): Promise<ShopProduct[]> => {
  await connection(); // live stock on every request
  const { data, error } = await createAdminClient()
    .from("products")
    .select("sku, name, category, unit_price, inventory(on_hand)")
    .eq("is_active", true)
    .order("category")
    .order("name");
  if (error) throw new Error("Could not load the store.");
  // Stable sort: keeps the category/name order from the query inside each band.
  return (data as unknown as Row[]).map(toProduct).sort((a, b) => BAND_ORDER[a.availability.band] - BAND_ORDER[b.availability.band]);
});

export async function getShopProduct(sku: string): Promise<ShopProduct | null> {
  await connection();
  const { data } = await createAdminClient()
    .from("products")
    .select("sku, name, category, unit_price, inventory(on_hand)")
    .eq("is_active", true)
    .eq("sku", sku)
    .maybeSingle();
  return data ? toProduct(data as unknown as Row) : null;
}
