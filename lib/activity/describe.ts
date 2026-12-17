// Turns audit_log rows (written by database triggers, as JSON before/after) into one plain sentence each for the
// Activity log screen, plus a category for filtering. Pure: names come in as lookups.

export type AuditRow = {
  id: number;
  user_id: string | null;
  action: string;
  entity: string;
  entity_id: string | null;
  details: Record<string, unknown>;
  created_at: string;
};

export type Lookups = {
  products: Map<string, { sku: string; name: string }>;
  suppliers: Map<string, { code: string; name: string }>;
};

export type ActivityKind = "stock" | "alerts" | "settings" | "catalog" | "imports" | "store";

export type Activity = {
  id: number;
  at: string;
  userId: string | null;
  kind: ActivityKind;
  text: string;
  /** Link to the screen that shows the thing that changed, when there is one. */
  href?: string;
};

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj => (v && typeof v === "object" ? (v as Obj) : {});
const n = (v: unknown) => Number(v);
// Whole dollars without cents ("$30,000"); otherwise always two decimals ("$539.90", never "$539.9").
const usd = (v: unknown) => {
  const cents = Number.isInteger(n(v)) ? 0 : 2;
  return `$${n(v).toLocaleString("en-US", { minimumFractionDigits: cents, maximumFractionDigits: 2 })}`;
};
const count = (v: unknown) => n(v).toLocaleString("en-US");
const day = (v: unknown) =>
  new Date(`${String(v).slice(0, 10)}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

const REASON: Record<string, string> = { stockout: "stock-out", excess: "excess stock", late_supplier: "late order" };
const ADJUST: Record<string, string> = { cycle_count: "cycle count", damaged: "damaged", returned: "returned", other: "other" };
const DATASET: Record<string, string> = {
  suppliers: "Suppliers",
  products: "Products",
  supplier_products: "Supplier terms",
  inventory: "Stock",
  sales: "Sales",
  purchase_orders: "Purchase orders",
};

// How each edited field reads, by table. Fields not listed (ids, timestamps) are ignored.
const FIELDS: Record<string, Record<string, (v: unknown) => string>> = {
  settings: {
    service_level: (v) => `${Math.round(n(v) * 1000) / 10}%`,
    review_period_days: (v) => `${count(v)} days`,
    excess_cover_days: (v) => `${count(v)} days`,
    carrying_cost_rate: (v) => `${Math.round(n(v) * 1000) / 10}%`,
    planner_hours_per_week: (v) => `${count(v)} h`,
    planner_hourly_cost: usd,
    app_cost_per_year: usd,
    business_date: day,
  },
  products: { unit_price: usd, is_active: (v) => (v ? "active" : "inactive"), name: String, category: String },
  suppliers: { quoted_lead_time_days: (v) => `${count(v)} days`, name: String, city: String, country: String },
  supplier_products: { unit_cost: usd, moq: count, case_pack: count, is_primary: (v) => (v ? "primary" : "backup") },
};
const LABEL: Record<string, string> = {
  service_level: "service level",
  review_period_days: "review period",
  excess_cover_days: "excess threshold",
  carrying_cost_rate: "carrying cost",
  planner_hours_per_week: "planner hours",
  planner_hourly_cost: "planner cost per hour",
  app_cost_per_year: "app cost",
  business_date: "data date",
  unit_price: "price",
  is_active: "status",
  quoted_lead_time_days: "quoted lead time",
  unit_cost: "cost",
  moq: "minimum order",
  case_pack: "case pack",
  is_primary: "role",
};

/** "price $10 → $12; status active → inactive" for the fields that changed. */
export function changes(entity: string, before: Obj, after: Obj): string {
  const fields = FIELDS[entity] ?? {};
  return Object.entries(fields)
    .filter(([k]) => k in after && JSON.stringify(before[k]) !== JSON.stringify(after[k]))
    .map(([k, fmt]) => `${LABEL[k] ?? k} ${fmt(before[k])} → ${fmt(after[k])}`)
    .join("; ");
}

export function describe(row: AuditRow, lookups: Lookups): Activity {
  const base = { id: row.id, at: row.created_at, userId: row.user_id };
  const d = obj(row.details);
  const before = obj(d.before);
  const after = obj(d.after);
  const product = (id: unknown) => lookups.products.get(String(id));
  const productText = (id: unknown) => {
    const p = product(id);
    return p ? `${p.name} (${p.sku})` : `product #${String(id)}`;
  };
  const productHref = (id: unknown) => (product(id) ? `/ops/products/${product(id)!.sku}` : undefined);

  switch (row.entity) {
    case "inventory":
      return {
        ...base,
        kind: "stock",
        text: `Adjusted stock of ${productText(row.entity_id)}: ${count(d.before)} → ${count(d.after)} (${ADJUST[String(d.reason)] ?? String(d.reason)})`,
        href: productHref(row.entity_id),
      };

    case "alert_actions": {
      const a = row.action === "delete" ? before : after;
      const what = `${REASON[String(a.reason)] ?? String(a.reason)} alert on ${productText(a.product_id)}`;
      const text =
        row.action === "delete"
          ? `Reopened the ${what}`
          : a.status === "snoozed"
            ? `Snoozed the ${what} until ${day(a.snoozed_until)}`
            : `Marked the ${what} as done`;
      return { ...base, kind: "alerts", text, href: productHref(a.product_id) };
    }

    case "settings":
      return { ...base, kind: "settings", text: `Changed settings: ${changes("settings", before, after) || "no visible change"}`, href: "/ops/tools/settings" };

    case "products":
      return {
        ...base,
        kind: "catalog",
        text: `Edited ${productText(row.entity_id)}: ${changes("products", before, after) || "no visible change"}`,
        href: productHref(row.entity_id),
      };

    case "suppliers": {
      const s = lookups.suppliers.get(String(row.entity_id));
      return {
        ...base,
        kind: "catalog",
        text: `Edited supplier ${s ? `${s.name} (${s.code})` : `#${String(row.entity_id)}`}: ${changes("suppliers", before, after) || "no visible change"}`,
        href: s ? `/ops/suppliers/${s.code}` : undefined,
      };
    }

    case "supplier_products": {
      const s = lookups.suppliers.get(String(after.supplier_id ?? before.supplier_id));
      return {
        ...base,
        kind: "catalog",
        text: `Changed terms of ${productText(row.entity_id)} from ${s ? s.name : "a supplier"}: ${changes("supplier_products", before, after) || "no visible change"}`,
        href: productHref(row.entity_id),
      };
    }

    case "import_batches":
      return {
        ...base,
        kind: "imports",
        text: `Imported ${DATASET[String(after.dataset)] ?? String(after.dataset)} from ${String(after.file_name)}: ${count(after.rows_ok)} rows saved, ${count(after.rows_failed)} rejected`,
        href: "/ops/tools/data-sources",
      };

    case "store_orders": {
      const lines = Array.isArray(d.lines) ? d.lines : [];
      const units = lines.reduce((s: number, l) => s + n(obj(l).qty), 0);
      return { ...base, kind: "store", text: `Store order #${String(row.entity_id)}: ${count(units)} ${units === 1 ? "unit" : "units"}, ${usd(d.total)}` };
    }

    case "demo":
      return { ...base, kind: "imports", text: "Reset the demo data to the sample", href: "/ops/tools/data-sources" };

    default:
      return { ...base, kind: "catalog", text: `${row.action} on ${row.entity}${row.entity_id ? ` #${row.entity_id}` : ""}` };
  }
}
