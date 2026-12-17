// 9-shop catalog: every active product with price and availability, filterable by category.
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ProductImage } from "@/components/product/product-image";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/cn";
import { getCatalog } from "@/lib/data/shop";
import { formatUnitPrice } from "@/lib/format";
import { AvailabilityText } from "./availability";

export const metadata: Metadata = { title: { absolute: "9-shop" } };

export default function ShopPage({ searchParams }: PageProps<"/shop">) {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <h1 className="font-display text-3xl sm:text-4xl">Good things for home, garden and pets</h1>
        <p className="text-muted">Home & kitchen, outdoor & garden, pet, personal care and gifts. Ships from our warehouse.</p>
      </div>
      <Suspense fallback={<CatalogSkeleton />}>
        <Catalog searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Catalog({ searchParams }: Pick<PageProps<"/shop">, "searchParams">) {
  const [params, products] = await Promise.all([searchParams, getCatalog()]);
  const categories = [...new Set(products.map((p) => p.category))];
  const category = typeof params.category === "string" && categories.includes(params.category) ? params.category : null;
  const shown = category ? products.filter((p) => p.category === category) : products;

  return (
    <>
      <nav aria-label="Categories" className="flex flex-wrap gap-2">
        {[null, ...categories].map((c) => (
          <Link
            key={c ?? "all"}
            href={c ? `/shop?category=${encodeURIComponent(c)}` : "/shop"}
            aria-current={c === category ? "page" : undefined}
            className={cn(
              "inline-flex min-h-9 items-center rounded-full border px-3 text-sm font-medium transition-colors",
              c === category ? "border-steel bg-steel text-white" : "border-line bg-surface hover:border-steel hover:text-steel",
            )}
          >
            {c ?? "All"}
          </Link>
        ))}
      </nav>

      <ul className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4">
        {shown.map((p) => (
          <li key={p.sku}>
            <Link
              href={`/shop/${p.sku}`}
              className="group flex h-full flex-col gap-2 rounded-xl border border-line bg-surface p-3 transition-colors hover:border-steel"
            >
              <ProductImage name={p.name} category={p.category} compact />
              <span className="text-sm font-medium leading-snug group-hover:text-steel">{p.name}</span>
              <span className="mt-auto flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                <span className="tabular font-semibold">{formatUnitPrice(p.price)}</span>
                <AvailabilityText value={p.availability} className="text-xs" />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}

function CatalogSkeleton() {
  return (
    <ul className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4" aria-hidden="true">
      {Array.from({ length: 8 }, (_, i) => (
        <li key={i} className="flex flex-col gap-2 rounded-xl border border-line p-3">
          <Skeleton className="aspect-square w-full rounded-xl" />
          <Skeleton className="h-4 w-3/4" />
          <Skeleton className="h-4 w-1/3" />
        </li>
      ))}
    </ul>
  );
}
