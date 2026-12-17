// Shell for every ops screen: sidebar on desktop, top bar + bottom tab bar on phones. The frame is static
// (instant); the user menu reads the session and the active tab reads the URL, so both stream in behind
// <Suspense>. Each page and server action checks access itself through lib/auth.ts.
import { Suspense } from "react";
import { AgentChat } from "@/components/agent/agent-chat";
import { signOut } from "@/app/login/actions";
import { BagMark, Wordmark } from "@/components/brand/logos";
import { ActiveNav } from "@/components/nav/active-nav";
import { NavList } from "@/components/nav/nav-list";
import { ToastProvider } from "@/components/ui/toast";
import { requireUser } from "@/lib/auth";
import { UserTrigger } from "@/components/nav/user-trigger";
import { cn } from "@/lib/cn";
import { formatDay } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";

export default function OpsLayout({ children }: LayoutProps<"/ops">) {
  return (
    <ToastProvider>
      <div className="min-h-dvh">
        {/* Desktop sidebar */}
        <aside className="group/side fixed inset-y-0 left-0 hidden w-64 flex-col border-r border-line bg-surface lg:flex">
          <div className="px-5 py-5">
            <Wordmark app="inventory" />
          </div>
          <nav aria-label="Main" className="flex-1 px-3">
            <Suspense fallback={<NavList variant="sidebar" activeHref={null} />}>
              <ActiveNav variant="sidebar" />
            </Suspense>
          </nav>
          {/* The demo store (a stand-in for the client's web store): a sale there shows up here.
              On hover it turns black and the logo slides right to reveal an arrow. */}
          <div className="relative px-3 pb-3">
            {/* Hovering the user's name (below) slides this card up out of the 9-shop button's top edge. */}
            <div className="pointer-events-none absolute inset-x-3 bottom-full flex justify-center overflow-hidden">
              <Suspense fallback={null}>
                <UserCard />
              </Suspense>
            </div>
            <a
              href="/shop"
              target="_blank"
              rel="noopener"
              aria-label="9-shop, the demo store (opens in a new tab)"
              className="group relative z-10 flex min-h-11 items-center overflow-hidden rounded-lg bg-steel px-3 text-white transition-colors duration-200 hover:bg-ink"
            >
              <span
                aria-hidden="true"
                className="absolute left-3 flex -translate-x-3 opacity-0 transition-all duration-200 group-hover:translate-x-0 group-hover:opacity-100 motion-reduce:transition-none"
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" className="size-5">
                  <path d="M15 5l-7 7 7 7" />
                </svg>
              </span>
              <span className="flex items-center gap-2 transition-transform duration-200 group-hover:translate-x-9 motion-reduce:transition-none">
                <BagMark title="" className="size-6" />
                <span className="font-display text-lg leading-none">9-shop</span>
              </span>
            </a>
          </div>
          <div className="flex flex-col gap-3 border-t border-line px-5 py-4">
            {/* Plain label, with a line under it that separates it from the user */}
            <div className="border-b border-line pb-3">
              <Suspense fallback={<SampleDataBadge />}>
                <SampleDataBadgeWithDate />
              </Suspense>
            </div>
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
    <span className="font-mono text-[11px] tracking-[0.08em] text-muted uppercase">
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
      {/* Full name, role and email: hover or Tab on desktop (card above the 9-shop button), tap on phones. */}
      <UserTrigger
        autoHideMs={compact ? 3000 : undefined}
        className="user-trigger group flex min-w-0 flex-1 items-center gap-3 rounded-lg outline-offset-2"
      >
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
        {compact && (
          // Phones: a clipping box (positioned on the sticky top bar) starts at the bar's bottom edge, so the card
          // slides out from under the bar, centered, with a gap. A tap opens it; it closes after 3 s or on tap elsewhere.
          <span className="pointer-events-none absolute inset-x-0 top-[calc(100%+1px)] flex justify-center overflow-hidden px-4 pt-2">
            <span className="block -translate-y-[calc(100%+0.5rem)] transition-transform duration-300 ease-out group-focus:translate-y-0 motion-reduce:transition-none">
              <UserDetails user={user} role={role} />
            </span>
          </span>
        )}
      </UserTrigger>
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

function UserDetails({ user, role, className }: { user: { fullName: string; email: string | null }; role: string; className?: string }) {
  return (
    <span role="tooltip" className={cn("flex w-max max-w-64 flex-col gap-0.5 rounded-lg bg-ink px-3 py-2 text-xs text-white", className)}>
      <span className="text-sm font-semibold break-words">{user.fullName}</span>
      <span className="text-white/80">{role}</span>
      {user.email && <span className="break-all text-white/80">{user.email}</span>}
    </span>
  );
}

/** Desktop card: hidden below the clip edge until the sidebar's user name is hovered or focused with Tab. */
async function UserCard() {
  const user = await requireUser();
  return (
    // mb-2 is the gap over the button; hidden, it sits fully below the clip edge (its height plus that gap).
    <div className="mb-2 translate-y-[calc(100%+0.5rem)] transition-transform duration-300 ease-out group-has-[.user-trigger:hover]/side:translate-y-0 group-has-[.user-trigger:focus-visible]/side:translate-y-0 motion-reduce:transition-none">
      <UserDetails user={user} role={user.role === "admin" ? "Admin" : "Ops lead"} className="max-w-full" />
    </div>
  );
}
