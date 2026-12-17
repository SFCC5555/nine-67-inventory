"use server";
// Planning settings: anyone can preview the effect of new values on the real data (nothing is saved);
// only admins save them.
// Saving changes every screen's numbers, so the stored Analytics value is marked stale too.
import { refresh } from "next/cache";
import { z } from "zod";
import { requireAdmin, requireUser } from "@/lib/auth";
import { getInventoryData } from "@/lib/data/inventory";
import { analyzeInventory } from "@/lib/inventory/analyze";
import { impactSummary, type ImpactSummary } from "@/lib/inventory/impact";
import { createClient } from "@/lib/supabase/server";

// Practical ranges, inside the database checks.
const planning = z.object({
  serviceLevel: z.number().min(0.8, "Service level from 80%.").max(0.995, "Service level up to 99.5%."),
  reviewDays: z.number().int().min(7, "Review period from 7 days.").max(90, "Review period up to 90 days."),
  excessDays: z.number().int().min(60, "Excess threshold from 60 days.").max(365, "Excess threshold up to 365 days."),
});

export type PreviewResult = { ok: true; before: ImpactSummary; after: ImpactSummary } | { ok: false; error: string };
export type SaveResult = { ok: true; message: string } | { ok: false; error: string };

export async function previewSettings(raw: z.input<typeof planning>): Promise<PreviewResult> {
  await requireUser();
  const parsed = planning.safeParse(raw);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the values." };
  const data = await getInventoryData();
  return {
    ok: true,
    before: impactSummary(analyzeInventory(data)),
    after: impactSummary(analyzeInventory({ ...data, settings: { ...data.settings, ...parsed.data } })),
  };
}

export async function saveSettings(raw: z.input<typeof planning>): Promise<SaveResult> {
  const user = await requireAdmin();
  const parsed = planning.safeParse(raw);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the values." };
  const s = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase
    .from("settings")
    .update({ service_level: s.serviceLevel, review_period_days: s.reviewDays, excess_cover_days: s.excessDays, updated_by: user.id })
    .eq("id", true);
  if (error) return { ok: false, error: "Could not save the settings. Try again." };
  await supabase.from("value_snapshots").delete().eq("id", 1);
  refresh();
  return { ok: true, message: "Settings saved. Every screen now uses them." };
}
