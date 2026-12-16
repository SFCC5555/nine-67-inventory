// Analytics: ROI calculator, backtest and projection vs the spreadsheet (step 10).
import type { Metadata } from "next";
import { Suspense } from "react";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { RowsSkeleton } from "@/components/ui/skeleton";
import { requireUser } from "@/lib/auth";

export const metadata: Metadata = { title: "Analytics" };

export default function AnalyticsPage() {
  return (
    <Suspense fallback={<RowsSkeleton />}>
      <Content />
    </Suspense>
  );
}

async function Content() {
  await requireUser();
  return (
    <div className="flex flex-col gap-8">
      <PageHeader eyebrow="Business value" title="Analytics" description="What the app is worth a year, and the evidence behind it." />
      <EmptyState title="Analytics are on the way" description="The ROI calculator, backtest and projection are built in a later step." />
    </div>
  );
}
