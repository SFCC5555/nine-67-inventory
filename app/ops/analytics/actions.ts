"use server";
// Analytics actions: recompute the stored value (any staff member) and save the ROI assumptions as the
// defaults everyone sees (admins only; RLS also allows only admins to update settings).
import { refresh } from "next/cache";
import { z } from "zod";
import { requireAdmin, requireUser } from "@/lib/auth";
import { computeAndStoreValue } from "@/lib/data/value";
import { createClient } from "@/lib/supabase/server";

export type ActionResult = { ok: true; message: string } | { ok: false; error: string };

export async function recalculateValue(): Promise<ActionResult> {
  await requireUser();
  try {
    await computeAndStoreValue();
    refresh();
    return { ok: true, message: "Analytics recalculated from the current data." };
  } catch {
    return { ok: false, error: "Could not recalculate. Try again." };
  }
}

// Same limits as the database checks, so a bad value gets a clear message instead of a database error.
const assumptions = z.object({
  carryingCostRate: z.number().min(0).max(1),
  plannerHoursPerWeek: z.number().min(0).max(80),
  plannerHourlyCost: z.number().min(0).max(1000),
  appCostPerYear: z.number().min(0).max(10_000_000),
});

export async function saveRoiAssumptions(raw: z.input<typeof assumptions>): Promise<ActionResult> {
  const user = await requireAdmin();
  const parsed = assumptions.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "Check the values: one is out of range." };
  const a = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase
    .from("settings")
    .update({
      carrying_cost_rate: a.carryingCostRate,
      planner_hours_per_week: a.plannerHoursPerWeek,
      planner_hourly_cost: a.plannerHourlyCost,
      app_cost_per_year: a.appCostPerYear,
      updated_by: user.id,
    })
    .eq("id", true);
  if (error) return { ok: false, error: "Could not save the assumptions. Try again." };
  refresh();
  return { ok: true, message: "Saved as the default for everyone." };
}
