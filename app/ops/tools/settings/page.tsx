// Settings: calculation settings such as the target service level (later step). Admin only.
import type { Metadata } from "next";
import { Suspense } from "react";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { RowsSkeleton } from "@/components/ui/skeleton";
import { requireAdmin } from "@/lib/auth";

export const metadata: Metadata = { title: "Settings" };

export default function SettingsPage() {
  return (
    <Suspense fallback={<RowsSkeleton />}>
      <Content />
    </Suspense>
  );
}

async function Content() {
  await requireAdmin();
  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        back={{ href: "/ops/tools", label: "Tools" }}
        eyebrow="Tools"
        title="Settings"
        description="How the app calculates: service level and planning defaults."
      />
      <EmptyState title="Settings are on the way" description="Calculation settings are added with the features that use them." />
    </div>
  );
}
