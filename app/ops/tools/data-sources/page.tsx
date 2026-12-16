// Data sources: import CSV/XLSX and see the last load (step 7).
import type { Metadata } from "next";
import { Suspense } from "react";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { RowsSkeleton } from "@/components/ui/skeleton";
import { requireUser } from "@/lib/auth";

export const metadata: Metadata = { title: "Data sources" };

export default function DataSourcesPage() {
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
      <PageHeader eyebrow="Tools" title="Data sources" description="Import sales, stock and purchase orders from CSV or Excel." />
      <EmptyState title="Imports come next" description="Loading the sample data is the next step." />
    </div>
  );
}
