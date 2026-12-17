// What each import file must contain, and how every row is checked before anything touches the database.
// Rules mirror the database constraints, so bad rows are reported with their line number instead of failing a
// whole batch on the server.
import { z } from "zod";
import type { CsvRecord, CsvTable } from "./csv";

export const DATASETS = ["suppliers", "products", "supplier_products", "inventory", "sales", "purchase_orders"] as const;
export type Dataset = (typeof DATASETS)[number];

export type RowError = { line: number; message: string };

// ── Field rules (CSV cells are always text) ──────────────────────────────────

const text = (max: number) =>
  z
    .string()
    .trim()
    .min(1, { error: "is required" })
    .max(max, { error: `is longer than ${max} characters` });

const wholeNumber = (min: number, max = 1_000_000_000) =>
  z
    .string()
    .trim()
    .regex(/^\d+$/, { error: "must be a whole number" })
    .transform(Number)
    .refine((n) => n >= min && n <= max, { error: `must be between ${min} and ${max}` });

const money = z
  .string()
  .trim()
  .regex(/^\d+(\.\d{1,2})?$/, { error: "must be an amount like 12.50" })
  .transform(Number);

const bool = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.enum(["true", "false", "yes", "no", "1", "0"], { error: "must be true or false" }))
  .transform((v) => v === "true" || v === "yes" || v === "1");

const isoDate = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, { error: "must be a date like 2026-12-15" })
  .refine((v) => !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) && new Date(`${v}T00:00:00Z`).toISOString().startsWith(v), {
    error: "is not a real date",
  });

const optionalDate = z
  .string()
  .trim()
  .transform((v) => (v === "" ? null : v))
  .pipe(isoDate.nullable());

// ── Row schemas ─────────────────────────────────────────────────────────────

const schemas = {
  suppliers: z.object({
    code: text(20),
    name: text(120),
    city: text(80),
    country: text(80),
    quoted_lead_time_days: wholeNumber(1, 365),
  }),
  products: z.object({
    sku: text(40),
    name: text(160),
    category: text(80),
    unit_price: money,
    is_active: bool,
  }),
  supplier_products: z.object({
    sku: text(40),
    supplier_code: text(20),
    unit_cost: money,
    moq: wholeNumber(1),
    case_pack: wholeNumber(1),
    is_primary: bool,
  }),
  inventory: z.object({
    sku: text(40),
    on_hand: wholeNumber(0),
  }),
  sales: z.object({
    date: isoDate,
    sku: text(40),
    channel: z.string().trim().toLowerCase().pipe(z.enum(["retail", "web"], { error: "must be retail or web" })),
    units: wholeNumber(0),
  }),
  purchase_orders: z
    .object({
      po_number: text(40),
      supplier_code: text(20),
      status: z
        .string()
        .trim()
        .toLowerCase()
        .pipe(z.enum(["open", "received", "cancelled"], { error: "must be open, received or cancelled" })),
      ordered_at: isoDate,
      expected_at: isoDate,
      received_at: optionalDate,
      sku: text(40),
      qty: wholeNumber(1),
    })
    .superRefine((row, ctx) => {
      if (row.expected_at < row.ordered_at) ctx.addIssue({ code: "custom", message: "expected_at is before ordered_at" });
      if ((row.status === "received") !== (row.received_at !== null))
        ctx.addIssue({ code: "custom", message: "received_at must be set only when status is received" });
      if (row.received_at !== null && row.received_at < row.ordered_at)
        ctx.addIssue({ code: "custom", message: "received_at is before ordered_at" });
    }),
} satisfies Record<Dataset, z.ZodType>;

export type RowOf<D extends Dataset> = z.output<(typeof schemas)[D]> & { line: number };

/** Columns each file must have (extra columns are ignored). */
export const COLUMNS: Record<Dataset, string[]> = {
  suppliers: ["code", "name", "city", "country", "quoted_lead_time_days"],
  products: ["sku", "name", "category", "unit_price", "is_active"],
  supplier_products: ["sku", "supplier_code", "unit_cost", "moq", "case_pack", "is_primary"],
  inventory: ["sku", "on_hand"],
  sales: ["date", "sku", "channel", "units"],
  purchase_orders: ["po_number", "supplier_code", "status", "ordered_at", "expected_at", "received_at", "sku", "qty"],
};

/** Natural key of a row: a file can't contain the same key twice. */
const keyOf: { [D in Dataset]: (row: RowOf<D>) => string } = {
  suppliers: (r) => r.code,
  products: (r) => r.sku,
  supplier_products: (r) => `${r.sku} · ${r.supplier_code}`,
  inventory: (r) => r.sku,
  sales: (r) => `${r.date} · ${r.sku} · ${r.channel}`,
  purchase_orders: (r) => `${r.po_number} · ${r.sku}`,
};

export type Validated<D extends Dataset> = { rows: RowOf<D>[]; errors: RowError[] };

export function validateTable<D extends Dataset>(dataset: D, table: CsvTable): Validated<D> {
  const missing = COLUMNS[dataset].filter((c) => !table.header.includes(c));
  if (missing.length > 0) {
    return { rows: [], errors: [{ line: 1, message: `Missing column(s): ${missing.join(", ")}` }] };
  }

  const rows: RowOf<D>[] = [];
  const errors: RowError[] = [];
  const seen = new Map<string, number>();

  for (const record of table.records) {
    const result = parseRow(dataset, record);
    if ("error" in result) {
      errors.push(result.error);
      continue;
    }
    const key = keyOf[dataset](result.row);
    const firstLine = seen.get(key);
    if (firstLine !== undefined) {
      errors.push({ line: record.line, message: `Duplicate of line ${firstLine} (${key})` });
      continue;
    }
    seen.set(key, record.line);
    rows.push(result.row);
  }

  errors.push(...crossRowErrors(dataset, rows));
  const badLines = new Set(errors.map((e) => e.line));
  return { rows: rows.filter((r) => !badLines.has(r.line)), errors: errors.sort((a, b) => a.line - b.line) };
}

function parseRow<D extends Dataset>(dataset: D, record: CsvRecord): { row: RowOf<D> } | { error: RowError } {
  const result = schemas[dataset].safeParse(record.values);
  if (result.success) return { row: { ...(result.data as z.output<(typeof schemas)[D]>), line: record.line } };
  const issue = result.error.issues[0];
  const field = issue.path.length > 0 ? `${String(issue.path[0])} ` : "";
  return { error: { line: record.line, message: `${field}${issue.message}` } };
}

/** Rules that need more than one row: one primary supplier per product, consistent purchase-order headers. */
function crossRowErrors(dataset: Dataset, rows: { line: number }[]): RowError[] {
  const errors: RowError[] = [];
  if (dataset === "supplier_products") {
    const primaryLine = new Map<string, number>();
    for (const row of rows as RowOf<"supplier_products">[]) {
      if (!row.is_primary) continue;
      const first = primaryLine.get(row.sku);
      if (first === undefined) primaryLine.set(row.sku, row.line);
      else errors.push({ line: row.line, message: `${row.sku} already has a primary supplier on line ${first}` });
    }
  }
  if (dataset === "purchase_orders") {
    const header = (r: RowOf<"purchase_orders">) =>
      [r.supplier_code, r.status, r.ordered_at, r.expected_at, r.received_at ?? ""].join("|");
    const first = new Map<string, RowOf<"purchase_orders">>();
    for (const row of rows as RowOf<"purchase_orders">[]) {
      const head = first.get(row.po_number);
      if (!head) first.set(row.po_number, row);
      else if (header(head) !== header(row))
        errors.push({
          line: row.line,
          message: `${row.po_number}: supplier, status or dates differ from line ${head.line}`,
        });
    }
  }
  return errors;
}
