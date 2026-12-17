"use client";
// The shopping bag, kept in localStorage so it survives reloads. useSyncExternalStore reads it without a hydration
// mismatch (the server always renders an empty bag). Prices here are for display only: the order is charged at the
// database's prices.
import { useSyncExternalStore } from "react";

export const MAX_PER_PRODUCT = 10;

export type BagLine = { sku: string; name: string; price: number; qty: number };

const KEY = "9-shop-bag";
const EMPTY: BagLine[] = [];
const listeners = new Set<() => void>();
let cache: { raw: string | null; lines: BagLine[] } = { raw: null, lines: EMPTY };

function read(): BagLine[] {
  const raw = window.localStorage.getItem(KEY);
  if (raw === cache.raw) return cache.lines; // same array while nothing changed (required by useSyncExternalStore)
  let lines: BagLine[] = EMPTY;
  try {
    const parsed = raw ? JSON.parse(raw) : [];
    if (Array.isArray(parsed)) lines = parsed.filter((l) => typeof l?.sku === "string" && Number.isInteger(l?.qty) && l.qty > 0);
  } catch {
    // a damaged value just means an empty bag
  }
  cache = { raw, lines };
  return lines;
}

function write(lines: BagLine[]) {
  window.localStorage.setItem(KEY, JSON.stringify(lines));
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (e: StorageEvent) => e.key === KEY && listener(); // other tabs
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

export function useBag() {
  const lines = useSyncExternalStore(subscribe, read, () => EMPTY);
  return {
    lines,
    count: lines.reduce((s, l) => s + l.qty, 0),
    total: lines.reduce((s, l) => s + l.qty * l.price, 0),
    /** Adds units, never above MAX_PER_PRODUCT or the stock limit given. */
    add(item: Omit<BagLine, "qty">, qty: number, limit = MAX_PER_PRODUCT) {
      const current = read();
      const existing = current.find((l) => l.sku === item.sku);
      const cap = Math.min(MAX_PER_PRODUCT, limit);
      const nextQty = Math.min(cap, (existing?.qty ?? 0) + qty);
      write(existing ? current.map((l) => (l.sku === item.sku ? { ...l, qty: nextQty } : l)) : [...current, { ...item, qty: nextQty }]);
    },
    setQty(sku: string, qty: number) {
      write(read().map((l) => (l.sku === sku ? { ...l, qty: Math.max(1, Math.min(MAX_PER_PRODUCT, qty)) } : l)));
    },
    remove(sku: string) {
      write(read().filter((l) => l.sku !== sku));
    },
    clear() {
      write([]);
    },
  };
}
