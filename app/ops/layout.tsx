// Shell for every ops screen: sidebar on desktop, top bar + bottom tab bar on phones. The frame is static
// (instant); the user menu reads the session and the active tab reads the URL, so both stream in behind
// <Suspense>. Each page and server action checks access itself through lib/auth.ts.
import { Suspense } from "react";
import { AgentChat } from "@/components/agent/agent-chat";
import { signOut } from "@/app/login/actions";
import { Wordmark } from "@/components/brand/logos";
import { ActiveNav } from "@/components/nav/active-nav";
import { NavList } from "@/components/nav/nav-list";
import { ToastProvider } from "@/components/ui/toast";
import { requireUser } from "@/lib/auth";
import { formatDay } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";

export default function OpsLayout({ children }: LayoutProps<"/ops">) {
  return (
    <ToastProvider>
      <div className="min-h-dvh">
        {/* Desktop sidebar */}
        <aside className="fixed inset-y-0 left-0 hidden w-64 flex-col border-r border-line bg-surface lg:flex">
          <div className="px-5 py-5">
            <Wordmark app="inventory" />
          </div>
          <nav aria-label="Main" className="flex-1 px-3">
            <Suspense fallback={<NavList variant="sidebar" activeHref={null} />}>
              <ActiveNav variant="sidebar" />
            </Suspense>
          </nav>
          <div className="flex flex-col gap-3 border-t border-line px-5 py-4">
            <Suspense fallback={<SampleDataBadge />}>
              <SampleDataBadgeWithDate />
            </Suspense>
            <Suspense fallback={<span className="text-sm text-muted">…</span>}>
              <UserMenu />
            </Suspense>
          </div>
        </aside>

        {/* Phone top bar */}
        <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-line bg-surface/95 px-4 py-2.5 backdrop-blur lg:hidden">
          <Wordmark app="inventory" />
          <Suspense fallback={<span className="text-sm text-muted">…</span>}>
            <UserMenu compact />
          </Suspense>
        </header>

        <main className="px-4 pt-6 pb-28 sm:px-6 lg:ml-64 lg:px-10 lg:pt-10 lg:pb-12">
          <div className="mx-auto max-w-6xl">{children}</div>
        </main>

        {/* Phone bottom tab bar */}
        <nav
          aria-label="Main"
          className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden"
        >
          <Suspense fallback={<NavList variant="tabbar" activeHref={null} />}>
            <ActiveNav variant="tabbar" />
          </Suspense>
        </nav>

        {/* Inventory Agent: Ask button + panel (reads the current path, so inside Suspense) */}
        <Suspense fallback={null}>
          <AgentChat />
        </Suspense>
      </div>
    </ToastProvider>
  );
}

function SampleDataBadge({ asOf }: { asOf?: string }) {
  return (
    <span className="w-fit rounded-full border border-line px-2.5 py-0.5 font-mono text-[11px] tracking-[0.08em] text-muted uppercase">
      Sample data{asOf && ` · as of ${asOf}`}
    </span>
  );
}

/** The data's date (settings.business_date): every calculation counts from it, not from the calendar. */
async function SampleDataBadgeWithDate() {
  const supabase = await createClient();
  const { data } = await supabase.from("settings").select("business_date").maybeSingle();
  return <SampleDataBadge asOf={data ? formatDay(String(data.business_date), { year: false }) : undefined} />;
}

async function UserMenu({ compact = false }: { compact?: boolean }) {
  const user = await requireUser();
  const role = user.role === "admin" ? "Admin" : "Ops lead";
  const initial = user.fullName.trim().charAt(0).toUpperCase();

  return (
    <div className="flex items-center gap-3">
      <span
        aria-hidden="true"
        className="flex size-9 shrink-0 items-center justify-center rounded-full bg-ink text-sm font-semibold text-white"
      >
        {initial}
      </span>
      {!compact && (
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-sm font-semibold">{user.fullName}</span>
          <span className="text-xs text-muted">{role}</span>
        </span>
      )}
      <form action={signOut}>
        <button
          type="submit"
          className="min-h-9 rounded-lg px-2 text-sm font-medium text-steel hover:bg-steel-soft"
          aria-label={`Sign out ${user.fullName}`}
        >
          Sign out
        </button>
      </form>
    </div>
  );
}
