// Signed in, but the account has no profile in this app.
import type { Metadata } from "next";
import { signOut } from "@/app/login/actions";

export const metadata: Metadata = { title: "No access" };

export default function NoAccessPage() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-sm flex-col justify-center gap-4 px-4">
      <h1 className="text-2xl font-semibold">No access</h1>
      <p className="text-zinc-600 dark:text-zinc-400">
        Your account is signed in but has no role in this app. Ask an administrator to add you.
      </p>
      <form action={signOut}>
        <button type="submit" className="rounded-md border px-4 py-2 font-medium">
          Sign out
        </button>
      </form>
    </main>
  );
}
