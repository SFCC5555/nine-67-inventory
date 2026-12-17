// Writes validated rows to Supabase with the caller's client, so RLS decides who may import (admins only).
// Every write is an upsert on the natural key: importing the same file twice changes nothing, and the audit
// triggers only log rows whose values really changed.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Dataset, RowError, RowOf } from "./datasets";

export type WriteResult = { written: number; errors: RowError[]; warnings: string[] };

const CHUNK = 2000;

/** Rows of one dataset; the `dataset` tag tells TypeScript which row shape `rows` has. */
export type ValidBatch = { [D in Dataset]: { dataset: D; rows: RowOf<D>[] } }[Dataset];

export async function writeRows(supabase: SupabaseClient, batch: ValidBatch): Promise<WriteResult> {
  switch (batch.dataset) {
    case "suppliers":
      return upsertChunks(supabase, "suppliers", "code", batch.rows, withoutLine);
    case "products":
      return upsertChunks(supabase, "products", "sku", batch.rows, withoutLine);
    case "supplier_products":
      return writeSupplierProducts(supabase, batch.rows);
    case "inventory":
      return withProductIds(supabase, batch.rows, (resolved) =>
        upsertChunks(supabase, "inventory", "product_id", resolved, (r) => ({ product_id: r.productId, on_hand: r.on_hand })),
      );
    case "sales":
      return withProductIds(supabase, batch.rows, (resolved) =>
        upsertChunks(supabase, "sales_daily", "product_id,sale_date,channel", resolved, (r) => ({
          product_id: r.productId,
          sale_date: r.date,
          channel: r.channel,
          units: r.units,
        })),
      );
    case "purchase_orders":
      return writePurchaseOrders(supabase, batch.rows);
  }
}

// ── Helpers ─────────────────────────────────────────────────────────────────

/** The line number is only for error messages; it isn't a database column. */
function withoutLine<R extends { line: number }>(row: R): Omit<R, "line"> {
  const record: Partial<R> = { ...row };
  delete record.line;
  return record as Omit<R, "line">;
}

async function upsertChunks<R extends { line: number }>(
  supabase: SupabaseClient,
  table: string,
  onConflict: string,
  rows: R[],
  toRecord: (row: R) => Record<string, unknown>,
): Promise<WriteResult> {
  const result: WriteResult = { written: 0, errors: [], warnings: [] };
  for (let i = 0; i < rows.length; i += CHUNK) {
    const chunk = rows.slice(i, i + CHUNK);
    const { error } = await supabase.from(table).upsert(chunk.map(toRecord), { onConflict });
    if (error) {
      // The database rejected the whole chunk (e.g. permission denied); report it against its line range.
      const from = chunk[0].line;
      const to = chunk[chunk.length - 1].line;
      result.errors.push({ line: from, message: `Lines ${from}–${to} not saved: ${error.message}` });
    } else {
      result.written += chunk.length;
    }
  }
  return result;
}

/** Reads every row of a lookup table (paged, since the API returns at most 1,000 rows per request). */
async function idMap(supabase: SupabaseClient, table: "products" | "suppliers", key: "sku" | "code") {
  const map = new Map<string, number>();
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase.from(table).select(`id, ${key}`).order("id").range(from, from + 999);
    if (error) throw new Error(`Could not read ${table}: ${error.message}`);
    for (const row of data as Record<string, unknown>[]) map.set(String(row[key]), Number(row.id));
    if (data.length < 1000) return map;
  }
}

/** Replaces each row's SKU with the product id; rows with an unknown SKU become errors. */
async function withProductIds<R extends { line: number; sku: string }>(
  supabase: SupabaseClient,
  rows: R[],
  write: (resolved: (R & { productId: number })[]) => Promise<WriteResult>,
): Promise<WriteResult> {
  const products = await idMap(supabase, "products", "sku");
  const unknown: RowError[] = [];
  const resolved: (R & { productId: number })[] = [];
  for (const row of rows) {
    const productId = products.get(row.sku);
    if (productId === undefined) unknown.push({ line: row.line, message: `Unknown product ${row.sku} (import products first)` });
    else resolved.push({ ...row, productId });
  }
  const result = await write(resolved);
  return { ...result, errors: [...unknown, ...result.errors] };
}

async function writeSupplierProducts(supabase: SupabaseClient, rows: RowOf<"supplier_products">[]): Promise<WriteResult> {
  const [products, suppliers] = await Promise.all([
    idMap(supabase, "products", "sku"),
    idMap(supabase, "suppliers", "code"),
  ]);
  const errors: RowError[] = [];
  const resolved: (RowOf<"supplier_products"> & { productId: number; supplierId: number })[] = [];
  for (const row of rows) {
    const productId = products.get(row.sku);
    const supplierId = suppliers.get(row.supplier_code);
    if (productId === undefined) errors.push({ line: row.line, message: `Unknown product ${row.sku}` });
    else if (supplierId === undefined) errors.push({ line: row.line, message: `Unknown supplier ${row.supplier_code}` });
    else resolved.push({ ...row, productId, supplierId });
  }

  // Only one primary supplier per product is allowed at any moment, so clear the old primary first when it changes.
  const { data: current, error } = await supabase.from("supplier_products").select("product_id, supplier_id").eq("is_primary", true);
  if (error) throw new Error(`Could not read supplier_products: ${error.message}`);
  const currentPrimary = new Map(current.map((r) => [Number(r.product_id), Number(r.supplier_id)]));
  for (const row of resolved.filter((r) => r.is_primary)) {
    const old = currentPrimary.get(row.productId);
    if (old !== undefined && old !== row.supplierId) {
      const { error: clearError } = await supabase
        .from("supplier_products")
        .update({ is_primary: false })
        .eq("product_id", row.productId)
        .eq("supplier_id", old);
      if (clearError) errors.push({ line: row.line, message: `Could not change primary supplier: ${clearError.message}` });
    }
  }

  const result = await upsertChunks(supabase, "supplier_products", "product_id,supplier_id", resolved, (r) => ({
    product_id: r.productId,
    supplier_id: r.supplierId,
    unit_cost: r.unit_cost,
    moq: r.moq,
    case_pack: r.case_pack,
    is_primary: r.is_primary,
  }));

  const withPrimary = new Set(resolved.filter((r) => r.is_primary).map((r) => r.sku));
  const noPrimary = [...new Set(resolved.map((r) => r.sku))].filter((sku) => !withPrimary.has(sku));
  const warnings = noPrimary.length > 0 ? [`No primary supplier in this file for: ${noPrimary.join(", ")}`] : [];
  return { ...result, errors: [...errors, ...result.errors], warnings };
}

async function writePurchaseOrders(supabase: SupabaseClient, rows: RowOf<"purchase_orders">[]): Promise<WriteResult> {
  const [products, suppliers] = await Promise.all([
    idMap(supabase, "products", "sku"),
    idMap(supabase, "suppliers", "code"),
  ]);
  const errors: RowError[] = [];

  // One header per PO (validation already checked that all its lines agree).
  const headers = new Map<string, RowOf<"purchase_orders"> & { supplierId: number }>();
  const lines: (RowOf<"purchase_orders"> & { productId: number })[] = [];
  for (const row of rows) {
    const supplierId = suppliers.get(row.supplier_code);
    const productId = products.get(row.sku);
    if (supplierId === undefined) errors.push({ line: row.line, message: `Unknown supplier ${row.supplier_code}` });
    else if (productId === undefined) errors.push({ line: row.line, message: `Unknown product ${row.sku}` });
    else {
      if (!headers.has(row.po_number)) headers.set(row.po_number, { ...row, supplierId });
      lines.push({ ...row, productId });
    }
  }

  const poIds = new Map<string, number>();
  const headerRows = [...headers.values()];
  for (let i = 0; i < headerRows.length; i += CHUNK) {
    const chunk = headerRows.slice(i, i + CHUNK);
    const { data, error } = await supabase
      .from("purchase_orders")
      .upsert(
        chunk.map((h) => ({
          po_number: h.po_number,
          supplier_id: h.supplierId,
          status: h.status,
          ordered_at: h.ordered_at,
          expected_at: h.expected_at,
          received_at: h.received_at,
        })),
        { onConflict: "po_number" },
      )
      .select("id, po_number");
    if (error) errors.push({ line: chunk[0].line, message: `Purchase orders not saved: ${error.message}` });
    else for (const po of data) poIds.set(String(po.po_number), Number(po.id));
  }

  const saved = lines.filter((l) => poIds.has(l.po_number));
  const result = await upsertChunks(supabase, "purchase_order_lines", "po_id,product_id", saved, (l) => ({
    po_id: poIds.get(l.po_number),
    product_id: l.productId,
    qty: l.qty,
  }));
  return { ...result, errors: [...errors, ...result.errors] };
}
