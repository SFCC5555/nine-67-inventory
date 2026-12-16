// Shell for every ops screen. The frame is static (instant); the user menu reads the session, so it streams in
// behind <Suspense>. Each page and server action checks access itself through lib/auth.ts.
import { Suspense } from "react";
import { signOut } from "@/app/login/actions";
import { requireUser } from "@/lib/auth";

export default function OpsLayout({ children }: LayoutProps<"/ops">) {
  return (
    <div className="min-h-dvh">
      <header className="flex items-center justify-between gap-4 border-b px-4 py-3">
        <span className="font-semibold">Inventory Intelligence</span>
        <Suspense fallback={<span className="text-sm text-zinc-400">…</span>}>
          <UserMenu />
        </Suspense>
      </header>
      <main className="px-4 py-6">{children}</main>
    </div>
  );
}

async function UserMenu() {
  const user = await requireUser();
  return (
    <div className="flex items-center gap-3 text-sm">
      <span>
        {user.fullName} · {user.role === "admin" ? "Admin" : "Ops lead"}
      </span>
      <form action={signOut}>
        <button type="submit" className="underline">
          Sign out
        </button>
      </form>
    </div>
  );
}
