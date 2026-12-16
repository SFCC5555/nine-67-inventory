// Products: catalog and product detail with the reorder recommendation (step 8).
import type { Metadata } from "next";
import { Suspense } from "react";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { RowsSkeleton } from "@/components/ui/skeleton";
import { requireUser } from "@/lib/auth";

export const metadata: Metadata = { title: "Products" };

export default function ProductsPage() {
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
      <PageHeader eyebrow="Catalog" title="Products" description="Every product with its stock, cover and what to reorder." />
      <EmptyState title="Products arrive with the data import" description="The catalog and reorder recommendations are built in the next steps." />
    </div>
  );
}
