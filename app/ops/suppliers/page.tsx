// Suppliers: reliability, late purchase orders and supplier terms (step 8).
import type { Metadata } from "next";
import { Suspense } from "react";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { RowsSkeleton } from "@/components/ui/skeleton";
import { requireUser } from "@/lib/auth";

export const metadata: Metadata = { title: "Suppliers" };

export default function SuppliersPage() {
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
      <PageHeader eyebrow="Supplier watch" title="Suppliers" description="Who delivers on time, who is late, and their terms." />
      <EmptyState title="Suppliers arrive with the data import" description="Reliability, late purchase orders and terms are built in the next steps." />
    </div>
  );
}
