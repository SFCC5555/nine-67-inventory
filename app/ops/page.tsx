// Today: the home screen. Priority list, yearly value and late suppliers arrive in step 8; for now it greets
// the user and shows the admin-only notice.
import type { Metadata } from "next";
import { Suspense } from "react";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { RowsSkeleton } from "@/components/ui/skeleton";
import { requireUser } from "@/lib/auth";

export const metadata: Metadata = { title: "Today" };

export default function TodayPage({ searchParams }: PageProps<"/ops">) {
  return (
    <Suspense fallback={<RowsSkeleton />}>
      <TodayContent searchParams={searchParams} />
    </Suspense>
  );
}

// Session and query string are request data, so they are read inside the Suspense boundary.
async function TodayContent({ searchParams }: Pick<PageProps<"/ops">, "searchParams">) {
  const user = await requireUser();
  const { denied } = await searchParams;
  const firstName = user.fullName.trim().split(/\s+/)[0];

  return (
    <div className="flex flex-col gap-8">
      {denied === "admin" && (
        <p role="alert" className="rounded-lg border border-excess bg-surface px-4 py-3 text-sm text-excess">
          That screen is for admins only.
        </p>
      )}
      <PageHeader eyebrow={`Hello, ${firstName}`} title="Today" description="What needs your attention first." />
      <EmptyState
        title="Your priorities appear after the data import"
        description="Stock-outs, excess stock and late suppliers, ranked by dollars at risk."
      />
    </div>
  );
}
