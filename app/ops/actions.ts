"use server";
// Alert decisions from Today: mark handled, snooze 7 days, or undo. Both roles may do it; every decision is signed
// with the user's id (RLS checks it) and the audit trigger records it.
import { refresh } from "next/cache";
import { z } from "zod";
import { addDays } from "@/lib/dates";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

const SNOOZE_DAYS = 7;

const input = z.object({
  sku: z.string().trim().min(1).max(40),
  reason: z.enum(["stockout", "excess", "late_po"]),
  decision: z.enum(["handled", "snoozed", "reopen"]),
});

// The database names the late-PO alert after the supplier.
const DB_REASON = { stockout: "stockout", excess: "excess", late_po: "late_supplier" } as const;

export async function decideAlert(raw: z.input<typeof input>): Promise<{ ok: boolean; error?: string }> {
  const user = await requireUser();
  const parsed = input.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "Invalid request." };
  const { sku, reason, decision } = parsed.data;

  const supabase = await createClient();
  const [{ data: product }, { data: settings }] = await Promise.all([
    supabase.from("products").select("id").eq("sku", sku).maybeSingle(),
    supabase.from("settings").select("business_date").single(),
  ]);
  if (!product || !settings) return { ok: false, error: "Product not found." };

  const key = { product_id: product.id, reason: DB_REASON[reason] };
  const { error } =
    decision === "reopen"
      ? await supabase.from("alert_actions").delete().match(key)
      : await supabase.from("alert_actions").upsert(
          {
            ...key,
            status: decision,
            snoozed_until: decision === "snoozed" ? addDays(String(settings.business_date), SNOOZE_DAYS) : null,
            user_id: user.id,
            created_at: new Date().toISOString(),
          },
          { onConflict: "product_id,reason" },
        );
  if (error) return { ok: false, error: "Could not save. Try again." };

  refresh();
  return { ok: true };
}
