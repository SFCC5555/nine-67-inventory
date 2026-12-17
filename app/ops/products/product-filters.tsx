"use client";
// Product filters that apply as you choose: selects at once, search after a short pause. Everything stays in the
// URL (the server reads it), so a filtered list can still be shared.
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";

type Values = { q: string; category: string; status: string; sort: string };
const DEFAULTS: Values = { q: "", category: "", status: "all", sort: "risk" };
const SEARCH_DELAY_MS = 300;

const fieldClass =
  "min-h-11 rounded-lg border border-line bg-surface px-3 text-base font-normal hover:border-steel";

export function ProductFilters({
  values,
  categories,
  statuses,
  sorts,
}: {
  values: Values;
  categories: string[];
  statuses: [string, string][];
  sorts: [string, string][];
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [q, setQ] = useState(values.q);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  function apply(next: Partial<Values>) {
    const merged = { ...values, q, ...next };
    const params = new URLSearchParams();
    for (const key of Object.keys(DEFAULTS) as (keyof Values)[]) {
      const v = merged[key].trim();
      if (v && v !== DEFAULTS[key]) params.set(key, v);
    }
    const query = params.toString();
    // Any filter change goes back to page 1 (page is dropped from the URL).
    startTransition(() => router.replace(query ? `/ops/products?${query}` : "/ops/products", { scroll: false }));
  }

  function onSearch(text: string) {
    setQ(text);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => apply({ q: text }), SEARCH_DELAY_MS);
  }
  useEffect(() => () => clearTimeout(timer.current), []);

  const active = q.trim() !== "" || values.category !== "" || values.status !== "all" || values.sort !== "risk";

  return (
    <div
      role="search"
      aria-busy={pending}
      className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-4 sm:flex-row sm:flex-wrap sm:items-end"
    >
      <label className="flex flex-1 flex-col gap-1.5 text-sm font-medium sm:min-w-56">
        Search
        <input type="search" value={q} onChange={(e) => onSearch(e.target.value)} placeholder="SKU or name" className={fieldClass} />
      </label>
      <Select label="Category" value={values.category} onChange={(v) => apply({ category: v })} options={[["", "All categories"], ...categories.map((c) => [c, c] as [string, string])]} />
      <Select label="Status" value={values.status} onChange={(v) => apply({ status: v })} options={statuses} />
      <Select label="Sort by" value={values.sort} onChange={(v) => apply({ sort: v })} options={sorts} />
      {active && (
        <Button
          variant="ghost"
          onClick={() => {
            clearTimeout(timer.current);
            setQ("");
            startTransition(() => router.replace("/ops/products", { scroll: false }));
          }}
        >
          Clear filters
        </Button>
      )}
    </div>
  );
}

function Select({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: [string, string][] }) {
  return (
    <label className="flex flex-col gap-1.5 text-sm font-medium">
      {label}
      <select value={value} onChange={(e) => onChange(e.target.value)} className={`ui-select ${fieldClass}`}>
        {options.map(([v, text]) => (
          <option key={v} value={v}>
            {text}
          </option>
        ))}
      </select>
    </label>
  );
}
