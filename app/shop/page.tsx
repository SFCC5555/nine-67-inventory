// 9-shop catalog: every active product with price and availability. Search, availability and category live in the
// URL (?q=&stock=&category=), so a filtered view can be shared and works without JavaScript.
import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { Suspense } from "react";
import { ProductImage } from "@/components/product/product-image";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/cn";
import { filterCatalog, getCatalog, parseShopFilters, type ShopFilters } from "@/lib/data/shop";
import { formatUnitPrice } from "@/lib/format";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { AutoSubmitSelect } from "./auto-submit-select";
import { AvailabilityText } from "./availability";

export const metadata: Metadata = { title: { absolute: "9-shop" } };

export default function ShopPage({ searchParams }: PageProps<"/shop">) {
  return (
    <div className="flex flex-col gap-6">
      {/* Full-width blue band (title + search) under the white top bar; the catalog sits on the light page below.
          The negative margins cancel main's top padding and stretch the band to the window's edges. */}
      <section className="-mt-6 mx-[calc(50%-50vw)] bg-steel text-white sm:-mt-10">
        <div className="mx-auto flex max-w-6xl flex-col gap-5 px-4 py-8 sm:px-6 sm:py-12">
          <div className="flex flex-col gap-2">
            <h1 className="font-display text-3xl sm:text-4xl">Good things for home, garden and pets</h1>
            <p className="text-white/85">
              Home & kitchen, outdoor & garden, pet, personal care and gifts. Ships from our warehouse.
            </p>
          </div>
          <Suspense fallback={<SearchForm filters={{ q: "", category: null, stock: null }} />}>
            <SearchFormFromUrl searchParams={searchParams} />
          </Suspense>
        </div>
      </section>
      <Suspense fallback={<CatalogSkeleton />}>
        <Catalog searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function SearchFormFromUrl({ searchParams }: Pick<PageProps<"/shop">, "searchParams">) {
  const params = await searchParams;
  const raw = typeof params.category === "string" ? params.category : null;
  // The category is only carried along here; the catalog validates it against the real list.
  return <SearchForm filters={parseShopFilters(params, raw ? [raw] : [])} />;
}

function SearchForm({ filters }: { filters: ShopFilters }) {
  const { category } = filters;
  // next/form: a GET form with client-side navigation (no full reload), keeping the scroll position.
  return (
    <Form action="/shop" scroll={false} role="search" className="flex flex-wrap items-end gap-2">
      {category && <input type="hidden" name="category" value={category} />}
      <label className="flex basis-full flex-col gap-1.5 text-sm font-medium sm:basis-auto sm:flex-1">
        Search
        <input
          type="search"
          name="q"
          defaultValue={filters.q}
          maxLength={60}
          placeholder="Product name or SKU"
          className="min-h-11 rounded-lg border border-white bg-surface px-3 text-base font-normal text-ink focus-visible:outline-white"
        />
      </label>
      <label className="flex flex-col gap-1.5 text-sm font-medium">
        Availability
        <AutoSubmitSelect
          name="stock"
          defaultValue={filters.stock ?? ""}
          className={cn(selectClass, "border-white focus-visible:outline-white")}
        >
          <option value="">All</option>
          <option value="in_stock">In stock</option>
          <option value="low">Low stock</option>
          <option value="out">Out of stock</option>
        </AutoSubmitSelect>
      </label>
      <button
        type="submit"
        className="min-h-11 rounded-lg bg-surface px-4 text-sm font-semibold text-steel transition-colors hover:bg-ink hover:text-white focus-visible:outline-white"
      >
        Search
      </button>
    </Form>
  );
}

async function Catalog({ searchParams }: Pick<PageProps<"/shop">, "searchParams">) {
  const [params, products] = await Promise.all([searchParams, getCatalog()]);
  const categories = [...new Set(products.map((p) => p.category))];
  const filters = parseShopFilters(params, categories);
  const { category } = filters;
  const shown = filterCatalog(products, filters);
  const filtered = Boolean(filters.q || filters.category || filters.stock);

  return (
    <>
      <nav aria-label="Categories" className="flex flex-wrap gap-2">
        {[null, ...categories].map((c) => (
          <Link
            key={c ?? "all"}
            href={shopHref({ ...filters, category: c })}
            aria-current={c === category ? "page" : undefined}
            className={cn(
              "inline-flex min-h-9 items-center rounded-full border px-3 text-sm font-medium transition-colors",
              c === category
                ? "border-steel bg-steel text-white"
                : "border-line bg-surface hover:border-steel hover:text-steel",
            )}
          >
            {c ?? "All"}
          </Link>
        ))}
      </nav>

      {filtered && (
        <p className="-mt-2 text-sm text-muted" aria-live="polite">
          {shown.length} {shown.length === 1 ? "product" : "products"}
          {filters.q && <> for “{filters.q}”</>} ·{" "}
          <Link href="/shop" className="font-medium text-steel hover:underline">
            Clear filters
          </Link>
        </p>
      )}

      {shown.length === 0 ? (
        <EmptyState
          title="No products match"
          description="Try another word, or clear the filters to see the whole store."
          action={
            <ButtonLink href="/shop" variant="secondary">
              Clear filters
            </ButtonLink>
          }
        />
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4">
          {shown.map((p) => (
            <li key={p.sku}>
              <Link
                href={`/shop/${p.sku}`}
                className="group flex h-full flex-col gap-2 rounded-xl border border-line bg-surface p-3 transition hover:border-steel hover:shadow-md"
              >
                <ProductImage name={p.name} category={p.category} compact />
                <span className="flex flex-col gap-0.5">
                  <span className="text-sm leading-snug font-medium group-hover:text-steel">{p.name}</span>
                  <span className="font-mono text-[11px] text-muted">{p.sku}</span>
                </span>
                <span className="mt-auto flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                  <span className="tabular font-semibold">{formatUnitPrice(p.price)}</span>
                  <AvailabilityText value={p.availability} className="text-xs" />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

const selectClass =
  "ui-select min-h-11 rounded-lg border border-line bg-surface px-3 text-base font-normal text-ink hover:border-steel";

/** Store URL that keeps the other filters. */
function shopHref(f: ShopFilters) {
  const qs = new URLSearchParams();
  if (f.q) qs.set("q", f.q);
  if (f.stock) qs.set("stock", f.stock);
  if (f.category) qs.set("category", f.category);
  const s = qs.toString();
  return s ? `/shop?${s}` : "/shop";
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
