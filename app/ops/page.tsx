// Placeholder for the Today screen (step 8). Proves the auth flow end to end.
import { Suspense } from "react";
import { requireUser } from "@/lib/auth";

export default function TodayPage({ searchParams }: PageProps<"/ops">) {
  return (
    <div className="flex flex-col gap-2">
      <h1 className="text-xl font-semibold">Today</h1>
      <Suspense fallback={<p className="text-zinc-400">Loading…</p>}>
        <TodayContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

// Session and query string are request data, so they are read inside the Suspense boundary.
async function TodayContent({ searchParams }: Pick<PageProps<"/ops">, "searchParams">) {
  const user = await requireUser();
  const { denied } = await searchParams;

  return (
    <>
      {denied === "admin" && <p className="text-sm text-amber-700">That screen is for admins only.</p>}
      <p>
        Signed in as {user.fullName} ({user.role}).
      </p>
    </>
  );
}
