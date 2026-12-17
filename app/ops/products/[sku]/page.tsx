// Product detail: where the stock stands, when it runs out, what to order from whom and why, and how the
// suppliers compare. All figures come from the same analysis as Today, so the numbers always match.
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ProductImage } from "@/components/product/product-image";
import { Badge } from "@/components/ui/badge";
import { Card, CardHeader } from "@/components/ui/card";
import { Kpi } from "@/components/ui/kpi";
import { PageHeader } from "@/components/ui/page-header";
import { RowsSkeleton } from "@/components/ui/skeleton";
import { Table, Td, Th } from "@/components/ui/table";
import { requireUser } from "@/lib/auth";
import { getInventoryAnalysis, type InventoryAnalysisResult } from "@/lib/data/inventory";
import { addDays, formatAhead, formatDay } from "@/lib/dates";
import { formatCount, formatDays, formatPercent, formatUnitPrice, formatUsd } from "@/lib/format";
import {
  actionLine,
  alertLine,
  LEAD_TIME_SOURCE,
  productStatus,
  recommendationLine,
  tradeOffLine,
  whyLine,
} from "@/lib/inventory/explain";
import { weeklyTotals } from "@/lib/inventory/history";
import { STATUS_LABEL, STATUS_TONE } from "../status";
import { ProductActions } from "./product-actions";
import { SalesChart } from "./sales-chart";
import { StockChart } from "./stock-chart";

export const metadata: Metadata = { title: "Product" };

const CHART_DAYS = 90;

export default function ProductPage({ params }: PageProps<"/ops/products/[sku]">) {
  return (
    <Suspense fallback={<RowsSkeleton rows={8} />}>
      <ProductContent params={params} />
    </Suspense>
  );
}

async function ProductContent({ params }: Pick<PageProps<"/ops/products/[sku]">, "params">) {
  const [user, { sku }, analysis] = await Promise.all([requireUser(), params, getInventoryAnalysis()]);
  const p = analysis.bySku.get(decodeURIComponent(sku).toUpperCase());
  if (!p) notFound();

  const { businessDate } = analysis;
  const { product, recommendation: rec } = p;
  const { status, usdAtRisk } = productStatus(p.alerts, product.isActive);
  const tradeOff = tradeOffLine(rec);
  const mainAlert = p.alerts.find((a) => a.reason === status);
  const needsOrder = rec.status === "order_now" || rec.status === "order_later";

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        back={{ href: "/ops/products", label: "Products" }}
        eyebrow={`${product.sku} · ${product.category}`}
        title={product.name}
        actions={<Badge tone={STATUS_TONE[status]}>{STATUS_LABEL[status]}</Badge>}
      />

      <div className="grid gap-6 sm:grid-cols-[minmax(0,14rem)_1fr]">
        <ProductImage name={product.name} category={product.category} className="max-w-56 sm:max-w-none" />
        <div className="flex flex-col gap-4">
          <section aria-label="Key numbers" className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            <Kpi
              label="In stock"
              value={formatCount(product.onHand)}
              hint={`Data as of ${formatDay(businessDate, { year: false })}`}
            />
            <Kpi
              label="Cover"
              value={Number.isFinite(p.coverDays) ? formatDays(p.coverDays) : "No sales"}
              hint="At forecast demand"
              tone={status === "excess" ? "excess" : "neutral"}
            />
            <Kpi
              label="Runs out"
              value={p.projection.stockoutDate ? formatAhead(p.projection.stockoutDate, businessDate) : "Not soon"}
              hint={p.projection.stockoutDate ? "Counting orders on the way" : "Within the next year"}
              tone={p.projection.stockoutDate ? "stockout" : "ok"}
            />
            <Kpi
              label="At risk"
              value={usdAtRisk > 0 ? formatUsd(usdAtRisk, { compact: true }) : "—"}
              hint="Margin and carrying cost"
            />
          </section>

          {p.alerts.length > 0 && (
            <ul className="flex flex-col gap-2">
              {p.alerts.map((a) => (
                <li
                  key={`${a.reason}-${"poNumber" in a ? a.poNumber : ""}`}
                  className="flex flex-wrap items-center gap-2 text-sm"
                >
                  <Badge tone={STATUS_TONE[a.reason]}>{STATUS_LABEL[a.reason]}</Badge>
                  {alertLine(a, businessDate)}
                </li>
              ))}
            </ul>
          )}

          <ProductActions
            sku={product.sku}
            onHand={product.onHand}
            unitPrice={product.unitPrice}
            isActive={product.isActive}
            suppliers={p.suppliers.map((sp) => ({ code: sp.supplierCode, name: sp.supplierName, isPrimary: sp.isPrimary }))}
            isAdmin={user.role === "admin"}
          />
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        <Card className="flex flex-col gap-4 lg:col-span-3">
          <CardHeader
            eyebrow="Recommendation"
            title={
              !product.isActive
                ? "Inactive · not reordered"
                : mainAlert
                  ? actionLine(mainAlert, rec, businessDate)
                  : recommendationLine(rec, businessDate)
            }
          />
          {product.isActive && status !== "excess" && (
            <>
              <p className="text-sm">{whyLine(rec)}</p>
              {tradeOff && <p className="rounded-lg bg-canvas px-3 py-2 text-sm">{tradeOff}</p>}
              {needsOrder && (
                <dl className="tabular grid grid-cols-2 gap-x-4 gap-y-3 text-sm sm:grid-cols-3">
                  <Fact label="Quantity" value={`${formatCount(rec.chosen.qty)} units`} />
                  <Fact label="Order cost" value={formatUsd(rec.chosen.orderCost)} />
                  <Fact label="Order by" value={rec.orderBy ? formatAhead(rec.orderBy, businessDate) : "—"} />
                  <Fact label="Arrives" value={formatAhead(rec.chosen.arrivesOn, businessDate)} />
                  <Fact
                    label="Lead time"
                    value={`${formatDays(rec.chosen.leadTimeDays)}, ${LEAD_TIME_SOURCE[rec.chosen.leadTimeSource]}`}
                  />
                  <Fact label="Safety stock" value={`${formatCount(rec.chosen.safetyStock)} units`} />
                </dl>
              )}
              {rec.flags.noPrimary && (
                <p className="text-sm text-excess">No primary supplier is set for this product.</p>
              )}
            </>
          )}
          {product.isActive && needsOrder && (
            <p className="text-xs text-muted">
              Quantity covers forecast demand until the order arrives plus the review period, keeps the safety stock,
              and subtracts stock on hand and orders on the way; rounded to the supplier&apos;s minimum and case pack.
            </p>
          )}
        </Card>

        <Card className="flex flex-col gap-3 lg:col-span-2">
          <CardHeader eyebrow="Next 90 days" title="Projected stock" />
          <StockChart
            days={p.projection.days
              .slice(0, CHART_DAYS)
              .map((d) => ({ date: d.date, closing: d.closing, lost: d.lost }))}
            safetyStock={rec.chosen.safetyStock}
          />
          <p className="text-xs text-muted">
            If nothing new is ordered: stock on hand, minus forecast demand, plus orders on the way.
          </p>
        </Card>
      </div>

      <Card className="flex flex-col gap-3">
        <CardHeader eyebrow="Last 12 months" title="Units sold per week" />
        <SalesChart weeks={weeklyTotals(product.dailyUnits, addDays(businessDate, -product.dailyUnits.length))} />
      </Card>

      <SupplierComparison analysis={analysis} sku={product.sku} />

      <Card className="flex flex-col gap-3">
        <CardHeader eyebrow="Inbound" title="Orders on the way" />
        {p.openPos.length === 0 ? (
          <p className="text-sm text-muted">No open purchase orders for this product.</p>
        ) : (
          <Table caption="Open purchase orders">
            <thead>
              <tr>
                <Th>PO</Th>
                <Th>Supplier</Th>
                <Th numeric>Units</Th>
                <Th>Promised</Th>
                <Th>Expected</Th>
              </tr>
            </thead>
            <tbody>
              {p.openPos.map(({ line, arrival }) => (
                <tr key={line.poNumber}>
                  <Td>
                    <span className="font-mono text-sm">{line.poNumber}</span>
                  </Td>
                  <Td>{analysis.supplierStats.get(line.supplierCode)?.name ?? line.supplierCode}</Td>
                  <Td numeric>{formatCount(line.qty)}</Td>
                  <Td>{formatDay(line.expectedAt, { year: false })}</Td>
                  <Td>
                    {formatDay(arrival.date, { year: false })}
                    {arrival.isLate && (
                      <Badge tone="late" className="ml-2">
                        {formatDays(arrival.daysLate)} late
                      </Badge>
                    )}
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
    </div>
  );
}

/** Every supplier that sells this product, with price, real lead time and reliability. */
function SupplierComparison({ analysis, sku }: { analysis: InventoryAnalysisResult; sku: string }) {
  const p = analysis.bySku.get(sku)!;
  const rec = p.recommendation;
  if (rec.flags.noSupplier) return null;
  return (
    <Card className="flex flex-col gap-3">
      <CardHeader eyebrow="Trade-offs" title="Supplier comparison" />
      <Table caption="Supplier comparison">
        <thead>
          <tr>
            <Th>Supplier</Th>
            <Th numeric>Unit cost</Th>
            <Th numeric>Lead time</Th>
            <Th numeric>On time</Th>
            <Th numeric>Min order</Th>
            <Th>Arrives</Th>
            <Th numeric>Order</Th>
          </tr>
        </thead>
        <tbody>
          {rec.options.map((o) => {
            const stats = analysis.supplierStats.get(o.supplierCode);
            const terms = p.suppliers.find((sp) => sp.supplierCode === o.supplierCode);
            const inTime = !rec.stockoutDate || o.arrivesOn <= rec.stockoutDate;
            return (
              <tr key={o.supplierCode} className={o === rec.chosen ? "bg-canvas" : undefined}>
                <Td>
                  <span className="font-medium">{o.supplierName}</span>
                  <span className="ml-2 inline-flex gap-1">
                    {o.supplierCode === rec.chosen.supplierCode && <Badge tone="ok">Recommended</Badge>}
                    {o.isPrimary && <Badge tone="neutral">Primary</Badge>}
                  </span>
                </Td>
                <Td numeric>{formatUnitPrice(o.unitCost)}</Td>
                <Td numeric>{formatDays(o.leadTimeDays)}</Td>
                <Td numeric>{stats?.onTimeRate != null ? formatPercent(stats.onTimeRate) : "—"}</Td>
                <Td numeric>
                  {terms ? `${formatCount(terms.moq)} · case ${formatCount(terms.casePack)}` : "—"}
                </Td>
                <Td>
                  <span className={inTime ? undefined : "text-stockout"}>
                    {formatAhead(o.arrivesOn, analysis.businessDate)}
                    {!inTime && " · after it runs out"}
                  </span>
                </Td>
                <Td numeric>
                  {o.qty > 0 ? `${formatCount(o.qty)} · ${formatUsd(o.orderCost, { compact: true })}` : "—"}
                </Td>
              </tr>
            );
          })}
        </tbody>
      </Table>
    </Card>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="font-medium">{value}</dd>
    </div>
  );
}
