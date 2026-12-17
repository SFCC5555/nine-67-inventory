// Staff sign-in for 9-inventory. Accounts are invite-only (no public sign-up).
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { BoxMark } from "@/components/brand/logos";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { safeNextPath } from "@/lib/safe-next-path";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <main className="flex min-h-dvh items-center justify-center px-4 py-10">
      <div className="flex w-full max-w-sm flex-col gap-6">
        <div className="flex flex-col items-center gap-3 text-center">
          <BoxMark title="" className="size-16" />
          <h1 className="font-display text-3xl">9-inventory</h1>
          <p className="text-sm text-balance text-muted">Sign in with the account your administrator created for you.</p>
        </div>
        <Card>
          <Suspense fallback={<FormSkeleton />}>
            <LoginFormWithNext searchParams={searchParams} />
          </Suspense>
        </Card>
        <p className="text-center text-xs text-muted">No sign-up: accounts are invite-only to keep the data protected.</p>
        <Link href="/shop" className="mx-auto text-sm font-medium text-steel hover:underline">
          ← Back to 9-shop
        </Link>
      </div>
    </main>
  );
}

// ?next= is request data, so it's read inside the Suspense boundary.
async function LoginFormWithNext({ searchParams }: Pick<PageProps<"/login">, "searchParams">) {
  const { next } = await searchParams;
  return <LoginForm next={safeNextPath(next)} />;
}

function FormSkeleton() {
  return (
    <div className="flex flex-col gap-4" aria-hidden="true">
      <Skeleton className="h-16" />
      <Skeleton className="h-16" />
      <Skeleton className="mt-5 h-11" />
    </div>
  );
}
