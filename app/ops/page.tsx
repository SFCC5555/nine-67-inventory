// Today: the home screen. What needs attention first, ranked by dollars at risk, with one line of why and one
// line of what to do. Every number comes from lib/inventory (tested), never from the LLM.
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Badge, type Tone } from "@/components/ui/badge";
import { buttonClasses } from "@/components/ui/button";
import { BrandCard, Card, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Kpi } from "@/components/ui/kpi";
import { PageHeader } from "@/components/ui/page-header";
import { RowsSkeleton, Skeleton } from "@/components/ui/skeleton";
import { requireUser } from "@/lib/auth";
import { cn } from "@/lib/cn";
import { getInventoryAnalysis } from "@/lib/data/inventory";
import { getValueSummary } from "@/lib/data/value";
import { formatDay } from "@/lib/dates";
import { formatCount, formatDays, formatPercent, formatUsd } from "@/lib/format";
import { actionLine, alertLine, REASON_LABEL } from "@/lib/inventory/explain";
import type { Alert } from "@/lib/inventory/priority";
import { createClient } from "@/lib/supabase/server";
import { AlertActions } from "./alert-actions";

export const metadata: Metadata = { title: "Today" };

const TONE: Record<Alert["reason"], Tone> = { stockout: "stockout", excess: "excess", late_po: "late" };
const FILTERS = ["all", "stockout", "excess", "late_po"] as const;
type Filter = (typeof FILTERS)[number];
const FILTER_LABEL: Record<Filter, string> = { all: "All", stockout: "Stock-outs", excess: "Excess", late_po: "Late suppliers" };
const PAGE = 15;

export default function TodayPage({ searchParams }: PageProps<"/ops">) {
  return (
    <Suspense fallback={<RowsSkeleton rows={8} />}>
      <TodayContent searchParams={searchParams} />
    </Suspense>
  );
}

// Session, data and query string are request data, so they are read inside the Suspense boundary.
async function TodayContent({ searchParams }: Pick<PageProps<"/ops">, "searchParams">) {
  const [user, params, analysis, decisions] = await Promise.all([
    requireUser(),
    searchParams,
    getInventoryAnalysis(),
    loadDecisions(),
  ]);
  const firstName = user.fullName.trim().split(/\s+/)[0];
  const { businessDate, totals, ranked, lateSuppliers } = analysis;

  if (analysis.products.length === 0) {
    return (
      <div className="flex flex-col gap-8">
        <PageHeader eyebrow={`Hello, ${firstName}`} title="Today" />
        <EmptyState
          title="No data yet"
          description="Upload the inventory workbook to see what needs attention first."
          action={
            user.role === "admin" ? (
              <Link href="/ops/tools/data-sources" className={buttonClasses()}>
                Go to Data sources
              </Link>
            ) : undefined
          }
        />
      </div>
    );
  }

  const filter: Filter = FILTERS.includes(params.reason as Filter) ? (params.reason as Filter) : "all";
  const showHidden = params.hidden === "1";
  // How many rows to show: grows by PAGE with "Show more" (?show=30), so the list keeps its order and position.
  const limit = Math.max(PAGE, Math.min(500, Number.parseInt(String(params.show ?? PAGE), 10) || PAGE));

  // Done = hidden; snoozed = hidden until the snooze date (business date) is reached.
  const isHidden = (sku: string, reason: Alert["reason"]) => {
    const d = decisions.get(`${sku}|${reason}`);
    return Boolean(d && (d.status === "handled" || (d.snoozedUntil !== null && d.snoozedUntil > businessDate)));
  };
  const visible = ranked.filter((r) => !isHidden(r.sku, r.alert.reason));
  const hiddenRows = ranked.filter((r) => isHidden(r.sku, r.alert.reason));
  const base = showHidden ? hiddenRows : visible;
  const rows = filter === "all" ? base : base.filter((r) => r.alert.reason === filter);
  const shown = rows.slice(0, limit);
  const count = (f: Filter) => (f === "all" ? base.length : base.filter((r) => r.alert.reason === f).length);

  const href = (next: Partial<{ reason: Filter; hidden: boolean; show: number }>) => {
    const q = new URLSearchParams();
    const reason = next.reason ?? filter;
    if (reason !== "all") q.set("reason", reason);
    if (next.hidden ?? showHidden) q.set("hidden", "1");
    if (next.show) q.set("show", String(next.show));
    const s = q.toString();
    return s ? `/ops?${s}` : "/ops";
  };

  return (
    <div className="flex flex-col gap-8">
      {params.denied === "admin" && (
        <p role="alert" className="rounded-lg border border-excess bg-surface px-4 py-3 text-sm text-excess">
          That screen is for admins only.
        </p>
      )}

      <PageHeader
        eyebrow={`Hello, ${firstName} · Data as of ${formatDay(businessDate)}`}
        title="Today"
        description={headline(totals)}
      />

      <section aria-label="Key numbers" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label="At risk" value={formatUsd(totals.usdAtRisk, { compact: true })} hint="Margin and carrying cost" tone="stockout" />
        <Kpi label="Stock-outs" value={formatCount(totals.stockoutsNext30Days)} hint="In the next 30 days" tone="stockout" />
        <Kpi label="Cash in excess" value={formatUsd(totals.cashInExcess, { compact: true })} hint={`Stock beyond ${analysis.settings.excessDays} days`} tone="excess" />
        <Kpi label="Late POs" value={formatCount(totals.latePos)} hint="Past their expected date" tone="late" />
      </section>

      <div className="grid gap-6 lg:grid-cols-3">
        <section aria-labelledby="priorities-title" className="flex flex-col gap-3 lg:col-span-2">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <h2 id="priorities-title" className="text-lg font-semibold">
              {showHidden ? "Done and snoozed" : "Priorities"}
            </h2>
            <Link href={href({ hidden: !showHidden })} className="text-sm font-medium text-steel hover:underline">
              {showHidden ? "Back to priorities" : `Done and snoozed (${hiddenRows.length})`}
            </Link>
          </div>

          <nav aria-label="Filter by reason" className="flex flex-wrap gap-2">
            {FILTERS.map((f) => (
              <Link
                key={f}
                href={href({ reason: f })}
                aria-current={f === filter ? "page" : undefined}
                className={cn(
                  "inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 text-sm font-medium transition-colors",
                  f === filter ? "border-ink bg-ink text-white" : "border-line bg-surface hover:border-steel hover:text-steel",
                )}
              >
                {FILTER_LABEL[f]} <span className="tabular opacity-80">{count(f)}</span>
              </Link>
            ))}
          </nav>

          {shown.length === 0 ? (
            <EmptyState
              good={!showHidden}
              title={showHidden ? "Nothing done or snoozed" : "Nothing needs attention here"}
              description={showHidden ? "Alerts you mark as done or snooze appear here." : "No alerts of this kind right now."}
            />
          ) : (
            <ol className="flex flex-col gap-2">
              {shown.map((r, i) => (
                <li key={`${r.sku}-${r.alert.reason}-${"poNumber" in r.alert ? r.alert.poNumber : ""}`}>
                  <Card className="flex gap-3 p-4">
                    <span aria-label={`Priority ${i + 1}`} className="tabular w-7 shrink-0 pt-0.5 text-sm font-semibold text-muted">
                      #{i + 1}
                    </span>
                    <div className="flex min-w-0 flex-1 flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="flex min-w-0 flex-col gap-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge tone={TONE[r.alert.reason]}>{REASON_LABEL[r.alert.reason]}</Badge>
                          <Link href={`/ops/products/${r.sku}`} className="font-semibold hover:text-steel hover:underline">
                            {r.name}
                          </Link>
                          <span className="font-mono text-xs text-muted">{r.sku}</span>
                        </div>
                        <p className="text-sm">{alertLine(r.alert, businessDate)}</p>
                        <p className="text-sm text-muted">→ {actionLine(r.alert, r.recommendation, businessDate)}</p>
                      </div>
                      <div className="flex shrink-0 flex-row items-center justify-between gap-3 sm:flex-col sm:items-end">
                        <div className="text-left sm:text-right">
                          <div className="tabular text-xl font-bold">{formatUsd(r.alert.usdAtRisk, { compact: true })}</div>
                          <div className="text-xs text-muted">{r.alert.reason === "excess" ? "carrying cost a year" : "margin at risk"}</div>
                        </div>
                        <AlertActions sku={r.sku} reason={r.alert.reason} hidden={showHidden} />
                      </div>
                    </div>
                  </Card>
                </li>
              ))}
            </ol>
          )}

          {rows.length > 0 && (
            <div className="flex flex-wrap items-center gap-3">
              {rows.length > shown.length && (
                <Link href={href({ show: limit + PAGE })} scroll={false} className={buttonClasses({ variant: "secondary" })}>
                  Show {Math.min(PAGE, rows.length - shown.length)} more
                </Link>
              )}
              <span className="tabular text-sm text-muted">
                Showing {formatCount(shown.length)} of {formatCount(rows.length)}
              </span>
            </div>
          )}
        </section>

        <aside className="flex flex-col gap-6">
          {/* Own boundary: the first visit after new data computes the value, and the priorities must not wait. */}
          <Suspense fallback={<Skeleton className="h-44 w-full rounded-xl" />}>
            <YearlyValueCard />
          </Suspense>
          <Card>
            <CardHeader eyebrow="Supplier watch" title="Late deliveries" />
            {lateSuppliers.length === 0 ? (
              <p className="text-sm text-muted">Every open order is on schedule.</p>
            ) : (
              <ul className="flex flex-col divide-y divide-line">
                {lateSuppliers.map((s) => (
                  <li key={s.code} className="flex flex-col gap-0.5 py-3 first:pt-0 last:pb-0">
                    <div className="flex items-center justify-between gap-2">
                      <Link href={`/ops/suppliers/${s.code}`} className="font-medium hover:text-steel hover:underline">
                        {s.name}
                      </Link>
                      <Badge tone="late">{formatDays(s.maxDaysLate)} late</Badge>
                    </div>
                    <span className="text-sm text-muted">
                      {s.poNumbers.length === 1 ? s.poNumbers[0] : `${s.poNumbers.length} open orders`} ·{" "}
                      {formatCount(s.units)} units
                      {s.onTimeRate !== null && ` · on time ${formatPercent(s.onTimeRate)} of the time`}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            <Link href="/ops/suppliers" className="mt-4 inline-block text-sm font-medium text-steel hover:underline">
              All suppliers →
            </Link>
          </Card>
        </aside>
      </div>
    </div>
  );
}

/** The app's yearly value (conservative ROI), linking to the evidence on Analytics. */
async function YearlyValueCard() {
  const { roi } = await getValueSummary();
  const { headline } = roi;
  return (
    <BrandCard eyebrow="Yearly value" title={`${headline.roi === null ? "—" : `${headline.roi.toFixed(1)}×`} ROI`} size="lg">
      <p className="tabular text-xl font-bold">
        {formatUsd(headline.benefit, { compact: true })} a year
        {headline.paybackMonths !== null && (
          <span className="ml-2 text-sm font-medium text-muted">pays back in {headline.paybackMonths.toFixed(1)} months</span>
        )}
      </p>
      <p className="mt-2 text-sm text-muted">
        {formatUsd(roi.stockReduced, { compact: true })} less stock on average than the spreadsheet process, fewer lost
        sales and planner time saved.
      </p>
      <Link href="/ops/analytics" className="mt-4 inline-block text-sm font-medium text-steel hover:underline">
        How it&apos;s calculated →
      </Link>
    </BrandCard>
  );
}

/** The day in one sentence, from the computed totals. */
function headline(totals: { usdAtRisk: number; stockoutsNext30Days: number; latePos: number }) {
  const parts = [];
  if (totals.stockoutsNext30Days > 0)
    parts.push(`${formatCount(totals.stockoutsNext30Days)} ${totals.stockoutsNext30Days === 1 ? "product" : "products"} may run out in the next 30 days`);
  if (totals.latePos > 0) parts.push(`${formatCount(totals.latePos)} purchase ${totals.latePos === 1 ? "order is" : "orders are"} late`);
  if (parts.length === 0) return "Nothing urgent today. Stock and orders are on track.";
  return `${parts.join(" and ")}. ${formatUsd(totals.usdAtRisk, { compact: true })} is at risk; start at the top.`;
}

/** Done / snoozed decisions, keyed by "sku|reason" (late_po is stored as late_supplier). */
async function loadDecisions() {
  const supabase = await createClient();
  const { data, error } = await supabase.from("alert_actions").select("reason, status, snoozed_until, products(sku)");
  if (error) throw new Error(`Could not load alert decisions: ${error.message}`);
  const map = new Map<string, { status: string; snoozedUntil: string | null }>();
  for (const row of data ?? []) {
    const product = row.products as unknown as { sku: string } | null;
    if (!product) continue;
    const reason = row.reason === "late_supplier" ? "late_po" : row.reason;
    map.set(`${product.sku}|${reason}`, { status: row.status, snoozedUntil: row.snoozed_until });
  }
  return map;
}
