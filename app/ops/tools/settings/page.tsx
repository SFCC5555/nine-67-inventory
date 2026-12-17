// Settings: the planning settings every calculation uses. Everyone can preview changes; only admins save them.
// The data date is shown but not edited here (it comes with the data); ROI assumptions live on Analytics.
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Card, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { RowsSkeleton } from "@/components/ui/skeleton";
import { requireUser } from "@/lib/auth";
import { formatDay } from "@/lib/dates";
import { formatUsd } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { SettingsForm } from "./settings-form";

export const metadata: Metadata = { title: "Settings" };

export default function SettingsPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        back={{ href: "/ops/tools", label: "Tools" }}
        eyebrow="Tools"
        title="Settings"
        description="How the app calculates: service level and planning defaults."
      />
      <Suspense fallback={<RowsSkeleton />}>
        <Content />
      </Suspense>
    </div>
  );
}

async function Content() {
  const user = await requireUser();
  const supabase = await createClient();
  const { data: s, error } = await supabase
    .from("settings")
    .select("business_date, service_level, review_period_days, excess_cover_days, carrying_cost_rate, planner_hours_per_week, planner_hourly_cost, app_cost_per_year, updated_at, updated_by")
    .single();
  if (error || !s) throw new Error("Could not load settings.");
  const { data: who } = s.updated_by
    ? await supabase.from("profiles").select("full_name").eq("user_id", s.updated_by).maybeSingle()
    : { data: null };

  return (
    <>
      <Card>
        <CardHeader eyebrow="Planning" title="Reorder and alert settings" />
        <SettingsForm
          canSave={user.role === "admin"}
          saved={{ serviceLevel: Number(s.service_level), reviewDays: Number(s.review_period_days), excessDays: Number(s.excess_cover_days) }}
        />
        <p className="mt-5 border-t border-line pt-3 text-xs text-muted">
          Last changed{" "}
          {new Date(s.updated_at).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/New_York", timeZoneName: "short" })}
          {who?.full_name && ` by ${who.full_name}`}.
        </p>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader eyebrow="Data" title={`Data as of ${formatDay(String(s.business_date))}`} />
          <p className="text-sm text-muted">
            Every calculation counts from this date: the last day of sales in the data. It comes with the data, so it
            changes when new data is imported, not here.
          </p>
        </Card>
        <Card>
          <CardHeader eyebrow="ROI" title="ROI assumptions" />
          <p className="text-sm text-muted">
            Carrying cost {Math.round(Number(s.carrying_cost_rate) * 100)}% a year · planner {Number(s.planner_hours_per_week)} h a
            week at {formatUsd(Number(s.planner_hourly_cost))} · app {formatUsd(Number(s.app_cost_per_year), { compact: true })} a
            year.
          </p>
          <Link href="/ops/analytics" className="mt-3 inline-block text-sm font-medium text-steel hover:underline">
            Edit them in the ROI calculator →
          </Link>
        </Card>
      </div>
    </>
  );
}
