"use server";
// Admin edits on a supplier: its quoted lead time and, per product, cost, minimum order and case pack.
// Validated here, enforced again by RLS (only admins update) and recorded by the audit triggers.
import { refresh } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export type ActionResult = { ok: true; message: string } | { ok: false; error: string };

const code = z.string().trim().min(1).max(20);

const leadTimeInput = z.object({ code, days: z.number().int().min(1, "At least 1 day.").max(365, "At most 365 days.") });

export async function updateLeadTime(raw: z.input<typeof leadTimeInput>): Promise<ActionResult> {
  await requireAdmin();
  const parsed = leadTimeInput.safeParse(raw);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the value." };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("suppliers")
    .update({ quoted_lead_time_days: parsed.data.days })
    .eq("code", parsed.data.code)
    .select("id");
  if (error || !data?.length) return { ok: false, error: "Could not save the lead time. Try again." };
  await staleAnalytics(supabase);
  refresh();
  return { ok: true, message: `Quoted lead time set to ${parsed.data.days} days.` };
}

const termsInput = z.object({
  code,
  sku: z.string().trim().min(1).max(40),
  unitCost: z.number().min(0, "Cost can't be negative.").max(100_000),
  moq: z.number().int().min(1, "Minimum order is at least 1.").max(1_000_000),
  casePack: z.number().int().min(1, "Case pack is at least 1.").max(10_000),
});

export async function updateTerms(raw: z.input<typeof termsInput>): Promise<ActionResult> {
  await requireAdmin();
  const parsed = termsInput.safeParse(raw);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the values." };
  const t = parsed.data;
  const supabase = await createClient();
  const [{ data: supplier }, { data: product }] = await Promise.all([
    supabase.from("suppliers").select("id").eq("code", t.code).maybeSingle(),
    supabase.from("products").select("id").eq("sku", t.sku).maybeSingle(),
  ]);
  if (!supplier || !product) return { ok: false, error: "Unknown supplier or product." };
  const { data, error } = await supabase
    .from("supplier_products")
    .update({ unit_cost: t.unitCost, moq: t.moq, case_pack: t.casePack })
    .eq("supplier_id", supplier.id)
    .eq("product_id", product.id)
    .select("product_id");
  if (error || !data?.length) return { ok: false, error: "This supplier doesn't sell that product, or it couldn't be saved." };
  await staleAnalytics(supabase);
  refresh();
  return { ok: true, message: `Terms for ${t.sku} saved.` };
}

// Terms change recommendations and the projection: the stored Analytics value is recomputed on the next visit.
async function staleAnalytics(supabase: Awaited<ReturnType<typeof createClient>>) {
  await supabase.from("value_snapshots").delete().eq("id", 1);
}
