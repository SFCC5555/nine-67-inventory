// Supplier detail: reliability (on time, real vs quoted lead time), its open orders with the date we now expect
// each one, and the products it supplies with their terms and status. Admins edit lead time and terms here.
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Badge } from "@/components/ui/badge";
import { Card, CardHeader } from "@/components/ui/card";
import { Kpi } from "@/components/ui/kpi";
import { PageHeader } from "@/components/ui/page-header";
import { RowsSkeleton } from "@/components/ui/skeleton";
import { Table, Td, Th } from "@/components/ui/table";
import { requireUser } from "@/lib/auth";
import { getInventoryAnalysis, getInventoryData } from "@/lib/data/inventory";
import { formatAhead, formatDay } from "@/lib/dates";
import { formatCount, formatDays, formatUnitPrice, formatUsd } from "@/lib/format";
import { supplierOverview } from "@/lib/inventory/suppliers";
import { STATUS_LABEL, STATUS_TONE } from "../../products/status";
import { gapText, onTimeText, onTimeTone } from "../reliability";
import { SupplierEdits } from "./supplier-edits";

export const metadata: Metadata = { title: "Supplier" };

export default function SupplierPage({ params }: PageProps<"/ops/suppliers/[code]">) {
  return (
    <Suspense fallback={<RowsSkeleton rows={8} />}>
      <Content params={params} />
    </Suspense>
  );
}

async function Content({ params }: Pick<PageProps<"/ops/suppliers/[code]">, "params">) {
  const [user, { code }, data, analysis] = await Promise.all([requireUser(), params, getInventoryData(), getInventoryAnalysis()]);
  const s = supplierOverview(data, analysis).find((r) => r.code === decodeURIComponent(code).toUpperCase());
  if (!s) notFound();
  const today = data.businessDate;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        back={{ href: "/ops/suppliers", label: "Suppliers" }}
        eyebrow={`${s.code} · ${s.city}, ${s.country}`}
        title={s.name}
      />

      <section aria-label="Key numbers" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi
          label="On time"
          value={onTimeText(s.onTimeRate).replace(" on time", "")}
          hint={s.receivedOrders ? `Of ${formatCount(s.receivedOrders)} received orders` : "No received orders yet"}
          tone={onTimeTone(s.onTimeRate)}
        />
        <Kpi
          label="Real lead time"
          value={s.realLeadTimeDays === null ? "—" : formatDays(Math.round(s.realLeadTimeDays))}
          hint={`Quoted ${formatDays(s.quotedLeadTimeDays)}${s.leadTimeGapDays !== null ? ` · ${gapText(s.leadTimeGapDays)}` : ""}`}
          tone={(s.leadTimeGapDays ?? 0) >= 3 ? "excess" : "neutral"}
        />
        <Kpi
          label="Open orders"
          value={formatCount(s.openPos.length)}
          hint={s.latePos ? `${formatCount(s.latePos)} late, up to ${formatDays(s.maxDaysLate)}` : `${formatCount(s.unitsOnOrder)} units, none late`}
          tone={s.latePos ? "late" : "neutral"}
        />
        <Kpi
          label="At risk"
          value={s.usdAtRisk > 0 ? formatUsd(s.usdAtRisk, { compact: true }) : "—"}
          hint={`On the ${formatCount(s.primaryFor)} products where it's primary`}
          tone={s.usdAtRisk > 0 ? "stockout" : "neutral"}
        />
      </section>

      {s.avgDelayDaysWhenLate !== null && (
        <p className="text-sm text-muted">
          When it&apos;s late, it&apos;s late by {formatDays(Math.round(s.avgDelayDaysWhenLate))} on average; late open orders
          are expected that much after their promised date.
        </p>
      )}

      {user.role === "admin" && (
        <SupplierEdits
          code={s.code}
          quotedLeadTimeDays={s.quotedLeadTimeDays}
          terms={s.products.map((p) => ({ sku: p.sku, name: p.name, unitCost: p.unitCost, moq: p.moq, casePack: p.casePack }))}
        />
      )}

      <Card className="flex flex-col gap-3">
        <CardHeader eyebrow="On the way" title="Open orders" />
        {s.openPos.length === 0 ? (
          <p className="text-sm text-muted">No open orders with this supplier.</p>
        ) : (
          <Table caption="Open orders">
            <thead>
              <tr>
                <Th>Order</Th>
                <Th>Ordered</Th>
                <Th>Promised</Th>
                <Th>Now expected</Th>
                <Th numeric>Units</Th>
                <Th>Products</Th>
              </tr>
            </thead>
            <tbody>
              {s.openPos.map((po) => (
                <tr key={po.poNumber} className="group hover:bg-canvas">
                  <Td>
                    <span className="font-mono text-sm">{po.poNumber}</span>
                  </Td>
                  <Td>{formatDay(po.orderedAt, { year: false })}</Td>
                  <Td>
                    <span className="inline-flex items-center gap-2">
                      {formatAhead(po.expectedAt, today)}
                      {po.daysLate > 0 && <Badge tone="late">{formatDays(po.daysLate)} late</Badge>}
                    </span>
                  </Td>
                  <Td>{formatAhead(po.expectedNow, today)}</Td>
                  <Td numeric>{formatCount(po.units)}</Td>
                  <Td wrap className="max-w-80">
                    {po.lines.map((l, i) => (
                      <span key={l.sku}>
                        {i > 0 && ", "}
                        <Link href={`/ops/products/${l.sku}`} className="hover:text-steel hover:underline">
                          {l.name}
                        </Link>
                        <span className="text-muted"> ×{formatCount(l.qty)}</span>
                      </span>
                    ))}
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>

      <Card className="flex flex-col gap-3">
        <CardHeader eyebrow="Catalog" title={`Products (${formatCount(s.products.length)})`} />
        <Table caption="Products from this supplier">
          <thead>
            <tr>
              <Th>Product</Th>
              <Th>Status</Th>
              <Th numeric>Unit cost</Th>
              <Th numeric>Min order</Th>
              <Th numeric>Case pack</Th>
              <Th>Role</Th>
              <Th numeric>At risk</Th>
            </tr>
          </thead>
          <tbody>
            {s.products.map((p) => (
              <tr key={p.sku} className="group hover:bg-canvas">
                <Td wrap className="max-w-72">
                  <Link href={`/ops/products/${p.sku}`} className="font-medium hover:text-steel hover:underline">
                    {p.name}
                  </Link>{" "}
                  <span className="font-mono text-xs text-muted">{p.sku}</span>
                </Td>
                <Td>
                  <Badge tone={STATUS_TONE[p.status]}>{STATUS_LABEL[p.status]}</Badge>
                </Td>
                <Td numeric>{formatUnitPrice(p.unitCost)}</Td>
                <Td numeric>{formatCount(p.moq)}</Td>
                <Td numeric>{formatCount(p.casePack)}</Td>
                <Td>{p.isPrimary ? <Badge tone="neutral">Primary</Badge> : <span className="text-muted">Backup</span>}</Td>
                <Td numeric>{p.usdAtRisk > 0 ? formatUsd(p.usdAtRisk, { compact: true }) : "—"}</Td>
              </tr>
            ))}
          </tbody>
        </Table>
      </Card>
    </div>
  );
}
