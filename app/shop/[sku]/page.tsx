// 9-shop product page: photo slot, price, availability and the demo order form.
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ProductImage } from "@/components/product/product-image";
import { Skeleton } from "@/components/ui/skeleton";
import { getShopProduct } from "@/lib/data/shop";
import { formatUnitPrice } from "@/lib/format";
import { AvailabilityText } from "../availability";
import { AddToBag } from "./add-to-bag";

export async function generateMetadata({ params }: PageProps<"/shop/[sku]">): Promise<Metadata> {
  const { sku } = await params;
  return { title: sku.toUpperCase() };
}

export default function ShopProductPage({ params }: PageProps<"/shop/[sku]">) {
  return (
    <div className="flex flex-col gap-6">
      <Link href="/shop" className="w-fit text-sm font-medium text-steel hover:underline">
        ← All products
      </Link>
      <Suspense fallback={<ProductSkeleton />}>
        <Product params={params} />
      </Suspense>
    </div>
  );
}

async function Product({ params }: Pick<PageProps<"/shop/[sku]">, "params">) {
  const { sku } = await params;
  const product = await getShopProduct(sku);
  if (!product) notFound();

  return (
    <div className="grid gap-6 md:grid-cols-2 md:gap-10">
      <ProductImage name={product.name} category={product.category} className="md:max-w-md" />
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <span className="font-mono text-[11px] tracking-[0.08em] text-muted uppercase">{product.category}</span>
          <h1 className="text-2xl font-semibold sm:text-3xl">{product.name}</h1>
          <span className="font-mono text-xs text-muted">{product.sku}</span>
        </div>
        <p className="tabular text-2xl font-semibold">{formatUnitPrice(product.price)}</p>
        <AvailabilityText value={product.availability} />
        <AddToBag
          sku={product.sku}
          name={product.name}
          price={product.price}
          stockLimit={product.availability.band === "out" ? 0 : (product.availability.left ?? 1000) /* plenty: the bag caps at 10 */}
        />
      </div>
    </div>
  );
}

function ProductSkeleton() {
  return (
    <div className="grid gap-6 md:grid-cols-2 md:gap-10" aria-hidden="true">
      <Skeleton className="aspect-square w-full rounded-xl md:max-w-md" />
      <div className="flex flex-col gap-3">
        <Skeleton className="h-8 w-2/3" />
        <Skeleton className="h-6 w-24" />
        <Skeleton className="h-11 w-40" />
      </div>
    </div>
  );
}
