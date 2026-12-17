// The Analytics value (backtest + projection) is slow to compute, so it is stored in value_snapshots and reused.
// Recomputed when missing (every data or settings change deletes it), when the business date moved, or when the
// calculation code changed (VALUE_LOGIC_VERSION), so there is no manual "Recalculate".
// ROI is never stored: it is computed on each view from the stored value and the current assumptions.
import "server-only";

import { cache } from "react";
import { getCurrentUser } from "@/lib/auth";
import { getInventoryAnalysis, getInventoryData } from "@/lib/data/inventory";
import { analyzeValue, type ValueAnalysis } from "@/lib/inventory/analytics";
import { valueRoi, type RoiAssumptions } from "@/lib/inventory/roi";
import { createClient } from "@/lib/supabase/server";

export type StoredValue = { value: ValueAnalysis; computedAt: string };

// Bump when analyzeValue (or what it depends on) changes: a stored result from older code is then recomputed.
const VALUE_LOGIC_VERSION = 2;

export async function computeAndStoreValue(): Promise<StoredValue> {
  const [data, analysis, user] = await Promise.all([getInventoryData(), getInventoryAnalysis(), getCurrentUser()]);
  const value = analyzeValue(data, analysis);
  const computedAt = new Date().toISOString();
  const supabase = await createClient();
  // Session client: RLS checks the user is staff and signs the row as them. A failed save only costs a recompute.
  const { error } = await supabase
    .from("value_snapshots")
    .upsert({
      id: 1,
      business_date: value.businessDate,
      result: { ...value, logicVersion: VALUE_LOGIC_VERSION },
      computed_at: computedAt,
      computed_by: user?.id ?? null,
    });
  if (error) console.error("value snapshot not saved", error.message);
  return { value, computedAt };
}

/** Stored value if it matches the business date and the code version; otherwise computed now (a few seconds) and stored. */
export const getValue = cache(async (): Promise<StoredValue> => {
  const supabase = await createClient();
  const [{ data: row }, data] = await Promise.all([
    supabase.from("value_snapshots").select("business_date, result, computed_at").maybeSingle(),
    getInventoryData(),
  ]);
  const stored = row?.result as (ValueAnalysis & { logicVersion?: number }) | undefined;
  if (row && stored && String(row.business_date) === data.businessDate && stored.logicVersion === VALUE_LOGIC_VERSION) {
    return { value: stored, computedAt: String(row.computed_at) }; // the extra logicVersion field is harmless
  }
  return computeAndStoreValue();
});

export const getRoiAssumptions = cache(async (): Promise<RoiAssumptions> => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("settings")
    .select("carrying_cost_rate, planner_hours_per_week, planner_hourly_cost, app_cost_per_year")
    .single();
  if (error) throw new Error(`Could not load ROI assumptions: ${error.message}`);
  return {
    carryingCostRate: Number(data.carrying_cost_rate),
    plannerHoursPerWeek: Number(data.planner_hours_per_week),
    plannerHourlyCost: Number(data.planner_hourly_cost),
    appCostPerYear: Number(data.app_cost_per_year),
  };
});

/** Value + ROI with the saved assumptions (Today's card, the agent). */
export const getValueSummary = cache(async () => {
  const [{ value, computedAt }, assumptions] = await Promise.all([getValue(), getRoiAssumptions()]);
  return { value, computedAt, assumptions, roi: valueRoi(value, assumptions) };
});
