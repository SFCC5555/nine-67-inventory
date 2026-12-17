"use client";
// Bag lines with quantity and remove, then "Place demo order". The idempotency key lives as long as the bag doesn't
// change, so a double click or a retry is the same order; changing the bag makes a new key.
import Link from "next/link";
import { useRef, useState, useTransition } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Spinner } from "@/components/ui/spinner";
import { formatUnitPrice } from "@/lib/format";
import { placeOrder, type OrderResult } from "../actions";
import { MAX_PER_PRODUCT, useBag } from "../bag-store";

const selectClass =
  "ui-select min-h-11 rounded-lg border border-line bg-surface px-3 text-base font-normal text-ink hover:border-steel";

export function BagView() {
  const bag = useBag();
  // Made on the first click (not while rendering) and reused until the bag's contents change.
  const keyRef = useRef<{ signature: string; key: string } | null>(null);
  const [result, setResult] = useState<OrderResult | null>(null);
  const [pending, startTransition] = useTransition();

  if (result?.ok) {
    return (
      <div
        role="status"
        className="flex flex-col gap-3 rounded-xl border border-ok bg-ok-soft p-5 text-sm"
      >
        <p className="text-base font-semibold text-ok">
          Order #{result.orderId} placed · {formatUnitPrice(result.total)}
        </p>
        <p className="text-muted">
          Stock went down and the sale now counts in 9-inventory. Staff can see
          each product there:
        </p>
        <ul className="flex flex-wrap gap-x-4 gap-y-1">
          {result.skus.map((sku) => (
            <li key={sku}>
              <Link
                href={`/ops/products/${sku}`}
                className="font-medium text-steel hover:underline"
              >
                {sku} in 9-inventory →
              </Link>
            </li>
          ))}
        </ul>
        <ButtonLink href="/shop" variant="brand" className="w-fit">
          Keep shopping
        </ButtonLink>
      </div>
    );
  }

  if (bag.lines.length === 0) {
    return (
      <EmptyState
        title="Your bag is empty"
        description="Add a few products and place a demo order to see it show up in 9-inventory."
        action={
          <ButtonLink href="/shop" variant="brand">
            Browse the store
          </ButtonLink>
        }
      />
    );
  }

  const order = () => {
    const signature = JSON.stringify(bag.lines.map((l) => [l.sku, l.qty]));
    if (keyRef.current?.signature !== signature)
      keyRef.current = { signature, key: crypto.randomUUID() };
    const { key } = keyRef.current;
    startTransition(async () => {
      const r = await placeOrder({
        lines: bag.lines.map(({ sku, qty }) => ({ sku, qty })),
        key,
      });
      setResult(r);
      if (r.ok) bag.clear();
    });
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_20rem] lg:items-start">
      <ul className="divide-y divide-line rounded-xl border border-line">
        {bag.lines.map((l) => (
          <li
            key={l.sku}
            className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center"
          >
            <div className="flex min-w-0 flex-1 flex-col">
              <Link
                href={`/shop/${l.sku}`}
                className="font-medium hover:text-steel"
              >
                {l.name}
              </Link>
              <span className="tabular text-sm text-muted">
                {formatUnitPrice(l.price)} each
              </span>
              {result && !result.ok && result.sku === l.sku && (
                <span className="text-sm text-stockout">{result.error}</span>
              )}
            </div>
            {/* Phones: controls on their own row under the name */}
            <div className="flex items-center gap-3">
              <label className="sr-only" htmlFor={`qty-${l.sku}`}>
                Quantity of {l.name}
              </label>
              <select
                id={`qty-${l.sku}`}
                value={l.qty}
                onChange={(e) => {
                  setResult(null);
                  bag.setQty(l.sku, Number(e.target.value));
                }}
                className={selectClass}
                disabled={pending}
              >
                {Array.from({ length: MAX_PER_PRODUCT }, (_, i) => i + 1).map(
                  (n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ),
                )}
              </select>
              <span className="tabular ml-auto w-20 text-right font-semibold sm:ml-0">
                {formatUnitPrice(l.price * l.qty)}
              </span>
              <button
                type="button"
                onClick={() => {
                  setResult(null);
                  bag.remove(l.sku);
                }}
                disabled={pending}
                className="min-h-11 rounded-lg px-2 text-sm font-medium text-steel hover:bg-steel-soft"
              >
                Remove
              </button>
            </div>
          </li>
        ))}
      </ul>

      <div className="flex flex-col gap-3 rounded-xl border border-line p-4">
        <p className="flex items-baseline justify-between">
          <span className="text-muted">Total</span>
          <span className="tabular text-2xl font-semibold">
            {formatUnitPrice(bag.total)}
          </span>
        </p>
        <Button variant="brand" onClick={order} disabled={pending}>
          {pending ? (
            <>
              <Spinner size="sm" label="Placing order" /> Placing order…
            </>
          ) : (
            "Place demo order"
          )}
        </Button>
        {result && !result.ok && !result.sku && (
          <p role="alert" className="text-sm text-stockout">
            {result.error}
          </p>
        )}
        <p className="text-xs text-muted">
          No payment or personal data is asked. Prices are confirmed by the
          store when the order is placed.
        </p>
      </div>
    </div>
  );
}
