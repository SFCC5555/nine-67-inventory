// Products: the whole catalog with stock, cover and status. Search, filter, sort and pages live in the URL, so a
// filtered list can be shared or bookmarked; the filters apply as you choose them (product-filters.tsx).
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { CategoryIcon } from "@/components/product/product-image";
import { Badge } from "@/components/ui/badge";
import { buttonClasses } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { RowsSkeleton } from "@/components/ui/skeleton";
import { Table, Td, Th } from "@/components/ui/table";
import { requireUser } from "@/lib/auth";
import { cn } from "@/lib/cn";
import { getInventoryAnalysis } from "@/lib/data/inventory";
import { formatCount, formatDays, formatUsd } from "@/lib/format";
import { actionLine, productStatus, recommendationLine, type ProductStatus } from "@/lib/inventory/explain";
import { ProductFilters } from "./product-filters";
import { salesTotals } from "@/lib/inventory/sales";
import { STATUS_LABEL, STATUS_TONE } from "./status";

export const metadata: Metadata = { title: "Products" };

const PAGE_SIZE = 25;
const STATUSES = ["all", "stockout", "late_po", "excess", "healthy", "inactive"] as const;
const SORTS = {
  risk: "Dollars at risk",
  sales: "Best-selling (90 days)",
  slow: "Slowest-selling (90 days)",
  cover: "Days of cover",
  name: "Name",
} as const;
type Sort = keyof typeof SORTS;

export default function ProductsPage({ searchParams }: PageProps<"/ops/products">) {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Catalog"
        title="Products"
        description="Every product with its stock, cover and what to do next."
      />
      <Suspense fallback={<RowsSkeleton rows={10} />}>
        <ProductsContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function ProductsContent({ searchParams }: Pick<PageProps<"/ops/products">, "searchParams">) {
  const [, params, analysis] = await Promise.all([requireUser(), searchParams, getInventoryAnalysis()]);
  if (analysis.products.length === 0) {
    return (
      <EmptyState title="No products yet" description="Products appear after the inventory workbook is imported." />
    );
  }

  const q = String(params.q ?? "").trim();
  const category = String(params.category ?? "");
  const status = STATUSES.includes(params.status as (typeof STATUSES)[number]) ? String(params.status) : "all";
  const sort: Sort = typeof params.sort === "string" && Object.hasOwn(SORTS, params.sort) ? (params.sort as Sort) : "risk";
  const bySales = sort === "sales" || sort === "slow";
  const categories = [...new Set(analysis.products.map((p) => p.product.category))].sort();

  const rows = analysis.products
    .map((p) => ({ p, sold: salesTotals(p.product.dailyUnits, p.product.unitPrice).units, ...productStatus(p.alerts, p.product.isActive) }))
    .filter(({ p }) => !q || `${p.product.sku} ${p.product.name}`.toLowerCase().includes(q.toLowerCase()))
    .filter(({ p }) => !category || p.product.category === category)
    .filter((r) => status === "all" || r.status === status)
    .sort((a, b) =>
      sort === "name"
        ? a.p.product.name.localeCompare(b.p.product.name)
        : sort === "cover"
          ? a.p.coverDays - b.p.coverDays
          : sort === "sales"
            ? b.sold - a.sold
            : sort === "slow"
              ? a.sold - b.sold
          : b.usdAtRisk - a.usdAtRisk || a.p.coverDays - b.p.coverDays,
    );

  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const page = Math.min(pages, Math.max(1, Number.parseInt(String(params.page ?? "1"), 10) || 1));
  const shown = rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const href = (next: Record<string, string | number>) => {
    const merged: Record<string, string> = {
      q,
      category,
      status,
      sort,
      page: "1",
      ...Object.fromEntries(Object.entries(next).map(([k, v]) => [k, String(v)])),
    };
    const query = new URLSearchParams(
      Object.entries(merged).filter(
        ([k, v]) =>
          v && !(k === "status" && v === "all") && !(k === "sort" && v === "risk") && !(k === "page" && v === "1"),
      ),
    ).toString();
    return query ? `/ops/products?${query}` : "/ops/products";
  };

  return (
    <div className="flex flex-col gap-4">
      <ProductFilters
        values={{ q, category, status, sort }}
        categories={categories}
        statuses={STATUSES.map((st) => [st, st === "all" ? "Any status" : STATUS_LABEL[st]] as [string, string])}
        sorts={Object.entries(SORTS)}
      />

      <p className="tabular text-sm text-muted">
        {rows.length === 0
          ? "No products match these filters."
          : `${formatCount(rows.length)} ${rows.length === 1 ? "product" : "products"} · showing ${formatCount((page - 1) * PAGE_SIZE + 1)}–${formatCount((page - 1) * PAGE_SIZE + shown.length)}`}
      </p>

      {shown.length > 0 && (
        <>
          {/* Desktop: dense table */}
          <div className="hidden md:block">
            <Table caption="Products" fitScreen>
              <thead>
                <tr>
                  <Th stickyLeft="left-0" className="w-28 min-w-28">
                    SKU
                  </Th>
                  <Th stickyLeft="left-28">Product</Th>
                  <Th className="hidden xl:table-cell">Category</Th>
                  {bySales && <Th numeric>Sold (90 d)</Th>}
                  <Th numeric>In stock</Th>
                  <Th numeric>Cover</Th>
                  <Th>Status</Th>
                  <Th>Next step</Th>
                  <Th numeric>At risk</Th>
                </tr>
              </thead>
              <tbody>
                {shown.map(({ p, sold, status: st, usdAtRisk }) => (
                  <tr key={p.product.sku} className="group hover:bg-canvas">
                    <Td stickyLeft="left-0" className="w-28 min-w-28">
                      <span className="font-mono text-sm">{p.product.sku}</span>
                    </Td>
                    <Td stickyLeft="left-28" wrap className="max-w-64">
                      <Link
                        href={`/ops/products/${p.product.sku}`}
                        className="font-medium hover:text-steel hover:underline"
                      >
                        {p.product.name}
                      </Link>
                    </Td>
                    <Td className="hidden xl:table-cell">
                      <span className="inline-flex items-center gap-2">
                        <CategoryIcon category={p.product.category} />
                        {p.product.category}
                      </span>
                    </Td>
                    {bySales && <Td numeric className="font-semibold">{formatCount(sold)}</Td>}
                    <Td numeric>{formatCount(p.product.onHand)}</Td>
                    <Td numeric>{coverText(p.coverDays)}</Td>
                    <Td>
                      <Badge tone={STATUS_TONE[st]}>{STATUS_LABEL[st]}</Badge>
                    </Td>
                    <Td wrap className="max-w-80">
                      <span className="text-sm text-muted">{nextStep(p, st, analysis.businessDate)}</span>
                    </Td>
                    <Td numeric>{usdAtRisk > 0 ? formatUsd(usdAtRisk, { compact: true }) : "—"}</Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </div>

          {/* Phones: one card per product */}
          <ul className="flex flex-col gap-2 md:hidden">
            {shown.map(({ p, sold, status: st, usdAtRisk }) => (
              <li key={p.product.sku}>
                <Link href={`/ops/products/${p.product.sku}`} className="block">
                  <Card className="flex flex-col gap-2 p-4 transition-colors hover:border-steel">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="font-medium">{p.product.name}</div>
                        <div className="font-mono text-xs text-muted">{p.product.sku}</div>
                        <div className="mt-1 flex items-center gap-1.5 text-xs text-muted">
                          <CategoryIcon category={p.product.category} className="size-3.5" />
                          {p.product.category}
                        </div>
                      </div>
                      <Badge tone={STATUS_TONE[st]}>{STATUS_LABEL[st]}</Badge>
                    </div>
                    <div className="tabular flex flex-wrap gap-x-4 gap-y-1 text-sm">
                      {bySales && <span className="font-semibold">{formatCount(sold)} sold in 90 days</span>}
                      <span>{formatCount(p.product.onHand)} in stock</span>
                      <span>{coverText(p.coverDays)} of cover</span>
                      {usdAtRisk > 0 && (
                        <span className="font-semibold">{formatUsd(usdAtRisk, { compact: true })} at risk</span>
                      )}
                    </div>
                    <p className="text-sm text-muted">{nextStep(p, st, analysis.businessDate)}</p>
                  </Card>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}

      {pages > 1 && (
        <nav aria-label="Pages" className="flex flex-wrap items-center justify-between gap-3">
          <span className="tabular text-sm text-muted">
            Page {page} of {pages}
          </span>
          <div className="flex gap-2">
            <PageLink href={href({ page: page - 1 })} disabled={page === 1}>
              ← Previous
            </PageLink>
            <PageLink href={href({ page: page + 1 })} disabled={page === pages}>
              Next →
            </PageLink>
          </div>
        </nav>
      )}
    </div>
  );
}

function coverText(days: number) {
  return Number.isFinite(days) ? formatDays(days) : "No sales";
}

/** Short next step for the list (the detail page explains it fully). */
function nextStep(
  p: Awaited<ReturnType<typeof getInventoryAnalysis>>["products"][number],
  status: ProductStatus,
  businessDate: string,
) {
  if (status === "inactive") return "Inactive · not reordered";
  const alert = p.alerts.find((a) => a.reason === status);
  if (alert) return actionLine(alert, p.recommendation, businessDate);
  return p.recommendation.status === "no_need" ? "No action needed" : recommendationLine(p.recommendation, businessDate);
}

function PageLink({ href, disabled, children }: { href: string; disabled: boolean; children: React.ReactNode }) {
  if (disabled) {
    return (
      <span
        aria-disabled="true"
        className={cn(buttonClasses({ variant: "secondary", size: "sm" }), "pointer-events-none opacity-50")}
      >
        {children}
      </span>
    );
  }
  return (
    <Link href={href} className={buttonClasses({ variant: "secondary", size: "sm" })}>
      {children}
    </Link>
  );
}
