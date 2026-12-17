// Suppliers: who delivers on time and who doesn't. Real lead time vs. what each supplier quotes, open and late
// orders, and the dollars at risk on the products it supplies as primary. Least reliable first.
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Kpi } from "@/components/ui/kpi";
import { PageHeader } from "@/components/ui/page-header";
import { RowsSkeleton } from "@/components/ui/skeleton";
import { Table, Td, Th } from "@/components/ui/table";
import { requireUser } from "@/lib/auth";
import { getInventoryAnalysis, getInventoryData } from "@/lib/data/inventory";
import { formatCount, formatPercent, formatUsd } from "@/lib/format";
import { supplierOverview } from "@/lib/inventory/suppliers";
import { gapText, onTimeText, onTimeTone } from "./reliability";

export const metadata: Metadata = { title: "Suppliers" };

export default function SuppliersPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow="Supplier watch" title="Suppliers" description="Who delivers on time, who is late, and what it puts at risk." />
      <Suspense fallback={<RowsSkeleton rows={8} />}>
        <Content />
      </Suspense>
    </div>
  );
}

async function Content() {
  const [, data, analysis] = await Promise.all([requireUser(), getInventoryData(), getInventoryAnalysis()]);
  const rows = supplierOverview(data, analysis);
  if (rows.length === 0) {
    return <EmptyState title="No suppliers yet" description="Suppliers appear after the inventory workbook is imported." />;
  }

  const received = rows.reduce((s, r) => s + r.receivedOrders, 0);
  const onTime = received ? rows.reduce((s, r) => s + (r.onTimeRate ?? 0) * r.receivedOrders, 0) / received : null;
  const lateNow = rows.filter((r) => r.latePos > 0);
  const slower = rows.filter((r) => (r.leadTimeGapDays ?? 0) >= 3);

  return (
    <>
      <section aria-label="Key numbers" className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Kpi
          label="Late now"
          value={formatCount(lateNow.length)}
          hint={`${formatCount(lateNow.reduce((s, r) => s + r.latePos, 0))} open orders past their date`}
          tone={lateNow.length ? "late" : "ok"}
        />
        <Kpi label="On time" value={onTime === null ? "—" : formatPercent(onTime)} hint={`Of ${formatCount(received)} received orders`} />
        <Kpi
          label="Slower than quoted"
          value={formatCount(slower.length)}
          hint="Suppliers 3+ days over their quote, on average"
          tone={slower.length ? "excess" : "ok"}
        />
      </section>

      {/* Desktop table */}
      <div className="hidden md:block">
        <Table caption="Suppliers">
          <thead>
            <tr>
              <Th>Supplier</Th>
              <Th>On time</Th>
              <Th numeric>Real lead time</Th>
              <Th numeric>vs quoted</Th>
              <Th>Open orders</Th>
              <Th numeric>Products</Th>
              <Th numeric>At risk</Th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.code} className="group hover:bg-canvas">
                <Td wrap className="max-w-72">
                  <Link href={`/ops/suppliers/${r.code}`} className="font-medium hover:text-steel hover:underline">
                    {r.name}
                  </Link>
                  <div className="text-xs text-muted">
                    <span className="font-mono">{r.code}</span> · {r.city}, {r.country}
                  </div>
                </Td>
                <Td>
                  <Badge tone={onTimeTone(r.onTimeRate)}>{onTimeText(r.onTimeRate)}</Badge>
                </Td>
                <Td numeric>{r.realLeadTimeDays === null ? `${r.quotedLeadTimeDays} d quoted` : `${Math.round(r.realLeadTimeDays)} d`}</Td>
                <Td numeric className={(r.leadTimeGapDays ?? 0) >= 3 ? "font-semibold text-excess" : "text-muted"}>
                  {gapText(r.leadTimeGapDays)}
                </Td>
                <Td>
                  {r.openPos.length === 0 ? (
                    <span className="text-muted">None</span>
                  ) : (
                    <span className="inline-flex items-center gap-2">
                      {formatCount(r.openPos.length)}
                      {r.latePos > 0 && <Badge tone="late">{formatCount(r.latePos)} late</Badge>}
                    </span>
                  )}
                </Td>
                <Td numeric>
                  {formatCount(r.products.length)}
                  <span className="text-muted"> · {formatCount(r.primaryFor)} primary</span>
                </Td>
                <Td numeric>{r.usdAtRisk > 0 ? formatUsd(r.usdAtRisk, { compact: true }) : "—"}</Td>
              </tr>
            ))}
          </tbody>
        </Table>
      </div>

      {/* Phones: one card per supplier */}
      <ul className="flex flex-col gap-2 md:hidden">
        {rows.map((r) => (
          <li key={r.code}>
            <Link href={`/ops/suppliers/${r.code}`} className="block">
              <Card className="flex flex-col gap-2 p-4 transition-colors hover:border-steel">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-medium">{r.name}</div>
                    <div className="text-xs text-muted">
                      <span className="font-mono">{r.code}</span> · {r.city}, {r.country}
                    </div>
                  </div>
                  <Badge tone={onTimeTone(r.onTimeRate)}>{onTimeText(r.onTimeRate)}</Badge>
                </div>
                <div className="tabular flex flex-wrap gap-x-4 gap-y-1 text-sm">
                  <span>
                    {r.realLeadTimeDays === null ? `${r.quotedLeadTimeDays} d quoted` : `${Math.round(r.realLeadTimeDays)} d lead time`}
                    {r.leadTimeGapDays !== null && <span className="text-muted"> ({gapText(r.leadTimeGapDays)})</span>}
                  </span>
                  <span>{formatCount(r.openPos.length)} open{r.latePos > 0 && `, ${formatCount(r.latePos)} late`}</span>
                  {r.usdAtRisk > 0 && <span className="font-semibold">{formatUsd(r.usdAtRisk, { compact: true })} at risk</span>}
                </div>
              </Card>
            </Link>
          </li>
        ))}
      </ul>
      <div className="flex flex-col gap-2 text-xs text-muted">
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <span className="font-medium text-ink">On time:</span>
          <Badge tone="stockout">under 60%</Badge>
          <Badge tone="late">60–84%</Badge>
          <Badge tone="ok">85% or more</Badge>
          <span>
            · <Badge tone="late">N late</Badge> = open orders past their promised date
          </span>
        </p>
        <p>
          On time and real lead time are measured from received orders; &ldquo;vs quoted&rdquo; in orange means 3+ days
          slower than promised. At risk = dollars at risk on the products where the supplier is primary.
        </p>
      </div>
    </>
  );
}
