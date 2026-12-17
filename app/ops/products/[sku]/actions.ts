"use server";
// Product detail writes. Stock: both roles, only through adjust_stock (validates, keeps before/after, audits).
// Edit: admins only (price, active, primary supplier); RLS enforces it again in the database.
import { refresh } from "next/cache";
import { z } from "zod";
import { requireAdmin, requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export type ActionResult = { ok: true; message: string } | { ok: false; error: string };

const REASONS = ["cycle_count", "damaged", "returned", "other"] as const;

const adjustInput = z.object({
  sku: z.string().trim().min(1).max(40),
  countedQty: z.coerce.number().int("Enter a whole number.").min(0, "Can't be negative.").max(10_000_000),
  reason: z.enum(REASONS, { error: "Choose a reason." }),
  note: z.string().trim().max(500).optional(),
});

// Database errors raised by adjust_stock, in plain words.
const ADJUST_ERRORS: Record<string, string> = {
  no_change: "That's already the stock on hand.",
  invalid_quantity: "Enter a quantity between 0 and 10,000,000.",
  invalid_reason: "Choose a reason.",
  unknown_product: "Product not found.",
  not_allowed: "Your account can't change stock.",
};

export async function adjustStock(raw: z.input<typeof adjustInput>): Promise<ActionResult> {
  await requireUser();
  const parsed = adjustInput.safeParse(raw);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const { sku, countedQty, reason, note } = parsed.data;

  const supabase = await createClient();
  const { data: product } = await supabase.from("products").select("id").eq("sku", sku).maybeSingle();
  if (!product) return { ok: false, error: "Product not found." };

  const { data, error } = await supabase.rpc("adjust_stock", {
    p_product_id: product.id,
    p_counted_qty: countedQty,
    p_reason: reason,
    p_note: note || null,
  });
  if (error) return { ok: false, error: ADJUST_ERRORS[error.message] ?? "Could not save. Try again." };

  // Stock on hand feeds the Analytics projection: recompute it on the next visit.
  await supabase.from("value_snapshots").delete().eq("id", 1);
  refresh();
  const delta = Number((data as { delta: number }).delta);
  return { ok: true, message: `Stock set to ${countedQty.toLocaleString("en-US")} (${delta > 0 ? "+" : ""}${delta.toLocaleString("en-US")}).` };
}

const editInput = z.object({
  sku: z.string().trim().min(1).max(40),
  unitPrice: z.coerce.number().min(0, "Price can't be negative.").max(100_000).transform((v) => Math.round(v * 100) / 100),
  isActive: z.boolean(),
  primarySupplierCode: z.string().trim().max(40).optional(),
});

export async function editProduct(raw: z.input<typeof editInput>): Promise<ActionResult> {
  await requireAdmin();
  const parsed = editInput.safeParse(raw);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const { sku, unitPrice, isActive, primarySupplierCode } = parsed.data;

  const supabase = await createClient();
  const { data: product } = await supabase.from("products").select("id").eq("sku", sku).maybeSingle();
  if (!product) return { ok: false, error: "Product not found." };

  // Unchanged values write nothing in the audit log (the trigger only fires on real changes).
  const { error } = await supabase.from("products").update({ unit_price: unitPrice, is_active: isActive }).eq("id", product.id);
  if (error) return { ok: false, error: "Could not save the product. Try again." };

  if (primarySupplierCode) {
    const { data: supplier } = await supabase.from("suppliers").select("id").eq("code", primarySupplierCode).maybeSingle();
    if (!supplier) return { ok: false, error: "Supplier not found." };
    const { error: primaryError } = await supabase.rpc("set_primary_supplier", { p_product_id: product.id, p_supplier_id: supplier.id });
    if (primaryError) {
      return { ok: false, error: primaryError.message === "unknown_supplier_product" ? "That supplier doesn't sell this product." : "Could not change the primary supplier." };
    }
  }

  // Price, active status and primary supplier feed Analytics: recompute it on the next visit.
  await supabase.from("value_snapshots").delete().eq("id", 1);
  refresh();
  return { ok: true, message: `${sku} saved.` };
}
