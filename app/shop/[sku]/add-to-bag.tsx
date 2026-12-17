"use client";
// Product page: choose a quantity and add it to the bag (checkout happens on the bag page, as one order).
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { MAX_PER_PRODUCT, useBag } from "../bag-store";

const selectClass =
  "ui-select min-h-11 rounded-lg border border-line bg-surface px-3 text-base font-normal text-ink hover:border-steel";

export function AddToBag({ sku, name, price, stockLimit }: { sku: string; name: string; price: number; stockLimit: number }) {
  const bag = useBag();
  const inBag = bag.lines.find((l) => l.sku === sku)?.qty ?? 0;
  const room = Math.max(0, Math.min(MAX_PER_PRODUCT, stockLimit) - inBag);
  const [qty, setQty] = useState(1);
  const [added, setAdded] = useState(false);

  if (stockLimit === 0) return <p className="text-sm text-muted">Out of stock for now. Check back soon.</p>;

  return (
    <div className="flex flex-col gap-3">
      {room > 0 ? (
        <form
          className="flex flex-wrap items-end gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            bag.add({ sku, name, price }, Math.min(qty, room), stockLimit);
            setAdded(true);
            setQty(1);
          }}
        >
          <label className="flex flex-col gap-1.5 text-sm font-medium">
            Quantity
            <select value={Math.min(qty, room)} onChange={(e) => setQty(Number(e.target.value))} className={selectClass}>
              {Array.from({ length: room }, (_, i) => i + 1).map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
          <Button type="submit" variant="brand">
            Add to bag
          </Button>
        </form>
      ) : (
        <p className="text-sm text-muted">You have the most this store allows for this product in your bag.</p>
      )}
      {(added || inBag > 0) && (
        <p role="status" className="text-sm">
          <span className="font-medium text-ok">{inBag} in your bag.</span>{" "}
          <Link href="/shop/bag" className="font-medium text-steel hover:underline">
            View bag and place the order →
          </Link>
        </p>
      )}
      <p className="text-xs text-muted">Demo store: no payment or personal data is asked. Up to {MAX_PER_PRODUCT} units per product.</p>
    </div>
  );
}
