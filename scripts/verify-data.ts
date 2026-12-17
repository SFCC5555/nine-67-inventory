// Read-only check of the loaded data: row counts per table and what the audit log recorded.
// Usage: npm run data:verify
import { createClient } from "@supabase/supabase-js";

const TABLES = [
  "suppliers",
  "products",
  "supplier_products",
  "inventory",
  "sales_daily",
  "purchase_orders",
  "purchase_order_lines",
  "import_batches",
] as const;

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!url || !secret) throw new Error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SECRET_KEY in .env.local");
  const supabase = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });

  console.log("Rows per table:");
  for (const table of TABLES) {
    const { count, error } = await supabase.from(table).select("*", { count: "exact", head: true });
    console.log(`  ${table.padEnd(22)} ${error ? `error: ${error.message}` : count}`);
  }

  const { data: audit, error } = await supabase.from("audit_log").select("action, entity");
  if (error) throw new Error(error.message);
  const byKind = new Map<string, number>();
  for (const row of audit) byKind.set(`${row.action} ${row.entity}`, (byKind.get(`${row.action} ${row.entity}`) ?? 0) + 1);
  console.log("Audit log entries:");
  for (const [kind, n] of byKind) console.log(`  ${kind.padEnd(30)} ${n}`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
