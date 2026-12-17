// 9-shop: the public demo store, a stand-in for the client's own web store. Customer-facing look (brand blue for
// actions), a clear "demo" notice, and a staff link into 9-inventory. No session needed.
import type { Metadata } from "next";
import Link from "next/link";
import { Wordmark } from "@/components/brand/logos";
import { BagButton } from "./bag-button";

export const metadata: Metadata = {
  title: { default: "9-shop", template: "%s · 9-shop" },
  description: "9-shop: home, kitchen, outdoor, pet, personal care and gifts.",
  openGraph: { siteName: "9-company", title: "9-shop", description: "9-shop: home, kitchen, outdoor, pet, personal care and gifts." },
};

export default function ShopLayout({ children }: LayoutProps<"/shop">) {
  return (
    <div className="flex min-h-dvh flex-col overflow-x-clip bg-canvas">
      <p className="bg-steel px-4 py-2 text-center text-xs text-white">
        Demo store: no payment is taken. Each order lowers stock and shows up in 9-inventory.
      </p>
      <header className="sticky top-0 z-30 border-b border-line bg-surface/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <Link href="/shop" aria-label="9-shop home" className="hover:text-steel">
            <Wordmark app="shop" />
          </Link>
          <div className="flex items-center gap-1">
            <Link href="/ops" className="min-h-9 rounded-lg px-2 py-2 text-sm font-medium text-steel hover:bg-steel-soft">
              Staff sign in
            </Link>
            <BagButton />
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-10">{children}</main>
      <footer className="border-t border-line bg-surface px-4 py-6 text-center text-xs text-muted">
        9-company · sample catalog for the 9-inventory demo
      </footer>
    </div>
  );
}
