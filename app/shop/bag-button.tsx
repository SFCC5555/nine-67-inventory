"use client";
// Header bag link with the number of units in it.
import Link from "next/link";
import { useBag } from "./bag-store";

export function BagButton() {
  const { count } = useBag();
  return (
    <Link
      href="/shop/bag"
      aria-label={count ? `Bag, ${count} ${count === 1 ? "item" : "items"}` : "Bag, empty"}
      className="relative flex size-11 items-center justify-center rounded-lg text-ink hover:bg-steel-soft hover:text-steel"
    >
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="size-6">
        <path d="M5 8h14l-1 12H6z" />
        <path d="M9 10V7a3 3 0 0 1 6 0v3" />
      </svg>
      {count > 0 && (
        <span className="tabular absolute top-0.5 right-0.5 flex min-w-5 items-center justify-center rounded-full bg-steel px-1 text-[11px] font-semibold text-white">
          {count}
        </span>
      )}
    </Link>
  );
}
