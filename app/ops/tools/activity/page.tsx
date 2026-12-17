// Activity log: who changed what, read from audit_log (written by database triggers, so no code path skips it).
// Read-only for both roles; each row is one plain sentence with a link to what changed.
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { LocalTime } from "@/components/local-time";
import { Badge, type Tone } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { RowsSkeleton } from "@/components/ui/skeleton";
import { describe, type ActivityKind, type AuditRow } from "@/lib/activity/describe";
import { requireUser } from "@/lib/auth";
import { cn } from "@/lib/cn";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Activity log" };

const LIMIT = 100;

// Filter → audit_log entities. Filtering in SQL keeps the limit meaningful.
const KINDS: Record<ActivityKind, { label: string; entities: string[]; tone: Tone }> = {
  alerts: { label: "Alerts", entities: ["alert_actions"], tone: "late" },
  stock: { label: "Stock", entities: ["inventory"], tone: "stockout" },
  settings: { label: "Settings", entities: ["settings"], tone: "excess" },
  catalog: { label: "Catalog", entities: ["products", "suppliers", "supplier_products"], tone: "ok" },
  imports: { label: "Imports", entities: ["import_batches", "demo"], tone: "neutral" },
  store: { label: "Store", entities: ["store_orders"], tone: "neutral" },
};

export default function ActivityPage({ searchParams }: PageProps<"/ops/tools/activity">) {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        back={{ href: "/ops/tools", label: "Tools" }}
        eyebrow="Tools"
        title="Activity log"
        description="Who changed what and when. Recorded by the database, so every change is here."
      />
      <Suspense fallback={<RowsSkeleton rows={8} />}>
        <Content searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Content({ searchParams }: Pick<PageProps<"/ops/tools/activity">, "searchParams">) {
  const [, params] = await Promise.all([requireUser(), searchParams]);
  const kind = typeof params.kind === "string" && Object.hasOwn(KINDS, params.kind) ? (params.kind as ActivityKind) : null;
  const supabase = await createClient();
  const { data: profiles } = await supabase.from("profiles").select("user_id, full_name").order("full_name");
  const people = (profiles ?? []).map((p) => ({ id: p.user_id as string, name: p.full_name as string }));
  // Only an id that belongs to a real profile is used in the query.
  const person = typeof params.user === "string" ? (people.find((p) => p.id === params.user) ?? null) : null;

  let query = supabase
    .from("audit_log")
    .select("id, user_id, action, entity, entity_id, details, created_at")
    .order("created_at", { ascending: false })
    .limit(LIMIT);
  if (kind) query = query.in("entity", KINDS[kind].entities);
  if (person) query = query.eq("user_id", person.id);

  const [{ data: rows, error }, { data: products }, { data: suppliers }] = await Promise.all([
    query,
    supabase.from("products").select("id, sku, name"),
    supabase.from("suppliers").select("id, code, name"),
  ]);
  if (error) throw new Error("Could not load the activity log.");

  const names = new Map(people.map((p) => [p.id, p.name]));
  // Keeps the other filter when one changes.
  const href = (next: { kind?: ActivityKind | null; user?: string | null }) => {
    const q = new URLSearchParams();
    const k = next.kind === undefined ? kind : next.kind;
    const u = next.user === undefined ? person?.id : next.user;
    if (k) q.set("kind", k);
    if (u) q.set("user", u);
    return q.size ? `/ops/tools/activity?${q}` : "/ops/tools/activity";
  };
  const chip = (active: boolean) =>
    cn(
      "inline-flex min-h-9 items-center rounded-full border px-3 text-sm font-medium transition-colors",
      active ? "border-ink bg-ink text-white" : "border-line bg-surface hover:border-steel hover:text-steel",
    );
  const lookups = {
    products: new Map((products ?? []).map((p) => [String(p.id), { sku: p.sku as string, name: p.name as string }])),
    suppliers: new Map((suppliers ?? []).map((s) => [String(s.id), { code: s.code as string, name: s.name as string }])),
  };
  const items = (rows as AuditRow[]).map((r) => describe(r, lookups));

  return (
    <>
      <div className="flex flex-col gap-2">
        <nav aria-label="Filter by type" className="flex flex-wrap gap-2">
          {[null, ...(Object.keys(KINDS) as ActivityKind[])].map((k) => (
            <Link key={k ?? "all"} href={href({ kind: k })} aria-current={k === kind ? "page" : undefined} className={chip(k === kind)}>
              {k ? KINDS[k].label : "All types"}
            </Link>
          ))}
        </nav>
        {/* The person filter appears only when used (by tapping a name in the list). */}
        {person ? (
          <p className="flex flex-wrap items-center gap-2 text-sm text-muted">
            Only changes by
            <Link
              href={href({ user: null })}
              aria-label={`Show changes by everyone (remove ${person.name})`}
              className="inline-flex items-center gap-1 rounded-md border border-ink px-2 py-0.5 text-xs font-medium text-ink transition-colors hover:border-steel hover:text-steel"
            >
              {person.name} <span aria-hidden="true">×</span>
            </Link>
          </p>
        ) : (
          <p className="text-xs text-muted">Tap a name to see only that person&apos;s changes.</p>
        )}
      </div>

      {items.length === 0 ? (
        <EmptyState
          title={kind || person ? "Nothing matches these filters" : "Nothing recorded yet"}
          description={kind || person ? "Try another type or person." : "Changes to settings, stock, alerts, the catalog and imports appear here."}
        />
      ) : (
        <div className="rounded-xl border border-line bg-surface">
          <ol className="divide-y divide-line">
            {items.map((a) => (
              <li key={a.id} className="flex flex-col gap-1.5 px-4 py-3 sm:flex-row sm:items-start sm:gap-4 sm:px-5">
                <div className="flex shrink-0 items-center gap-2 sm:w-44 sm:flex-col sm:items-start sm:gap-1">
                  <span className="tabular text-xs text-muted">
                    <LocalTime iso={a.at} />
                  </span>
                  <Badge tone={KINDS[a.kind].tone}>{KINDS[a.kind].label}</Badge>
                </div>
                <div className="flex min-w-0 flex-col gap-0.5">
                  <p className="text-sm">
                    {a.href ? (
                      <Link href={a.href} className="hover:text-steel hover:underline">
                        {a.text}
                      </Link>
                    ) : (
                      a.text
                    )}
                  </p>
                  <p className="text-xs text-muted">
                    {a.userId && names.has(a.userId) && a.userId !== person?.id ? (
                      <Link href={href({ user: a.userId })} className="hover:text-steel hover:underline">
                        {names.get(a.userId)}
                      </Link>
                    ) : a.userId ? (
                      (names.get(a.userId) ?? "A removed user")
                    ) : a.kind === "store" ? (
                      "Store customer"
                    ) : (
                      "System"
                    )}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      )}
      <p className="text-xs text-muted">
        Showing the latest {LIMIT}. Entries can&apos;t be edited or deleted from the app.
      </p>
    </>
  );
}
