// Staff sign-in. Unstyled on purpose until the design system step.
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { safeNextPath } from "@/lib/safe-next-path";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-sm flex-col justify-center gap-6 px-4">
      <h1 className="text-2xl font-semibold">Staff sign in</h1>
      <Suspense fallback={<div className="h-56" />}>
        <LoginFormWithNext searchParams={searchParams} />
      </Suspense>
      <Link href="/" className="text-sm text-zinc-500 underline">
        Back to the store
      </Link>
    </main>
  );
}

// ?next= is request data, so it's read inside the Suspense boundary.
async function LoginFormWithNext({ searchParams }: Pick<PageProps<"/login">, "searchParams">) {
  const { next } = await searchParams;
  return <LoginForm next={safeNextPath(next)} />;
}
