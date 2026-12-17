// Loads the six CSV files into Supabase with the same import code as the Data sources screen.
// Usage: npm run data:load -- <admin-email> [folder]   (folder defaults to sample-data)
// Signs in as that admin with the publishable key, so RLS applies: a non-admin account is refused by the
// database itself. Safe to run again: rows are upserted by natural key, so nothing is duplicated.
import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { DATASETS } from "../lib/import/datasets";
import { importFile } from "../lib/import/import-file";
import { askHidden } from "./ask-hidden";

const COUNTED_TABLES = [
  "suppliers",
  "products",
  "supplier_products",
  "inventory",
  "sales_daily",
  "purchase_orders",
  "purchase_order_lines",
  "import_batches",
  "audit_log",
] as const;

async function main() {
  const [email, folder = "sample-data"] = process.argv.slice(2);
  if (!email) {
    console.error("Usage: npm run data:load -- <admin-email> [folder]");
    process.exit(1);
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) throw new Error("Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY in .env.local");

  const supabase = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const password = await askHidden(`Password for ${email} (hidden): `);
  const { error: signInError } = await supabase.auth.signInWithPassword({ email, password });
  if (signInError) {
    console.error(`Sign-in failed: ${signInError.message}`);
    process.exit(1);
  }

  let failed = 0;
  // Order matters: products and suppliers must exist before the files that refer to them.
  for (const dataset of DATASETS) {
    const started = Date.now();
    const fileName = `${dataset}.csv`;
    const summary = await importFile(supabase, {
      dataset,
      fileName,
      text: readFileSync(join(folder, fileName), "utf8"),
    });
    failed += summary.rowsFailed;
    const seconds = ((Date.now() - started) / 1000).toFixed(1);
    console.log(`${fileName.padEnd(22)} ${String(summary.rowsOk).padStart(6)} ok  ${summary.rowsFailed} failed  (${seconds}s)`);
    for (const e of summary.errors.slice(0, 10)) console.log(`  line ${e.line}: ${e.message}`);
    if (summary.errors.length > 10) console.log(`  …and ${summary.errors.length - 10} more`);
    for (const w of summary.warnings) console.log(`  warning: ${w}`);
  }

  console.log("\nRows in the database:");
  for (const table of COUNTED_TABLES) {
    const { count, error } = await supabase.from(table).select("*", { count: "exact", head: true });
    console.log(`  ${table.padEnd(22)} ${error ? `error: ${error.message}` : count}`);
  }

  await supabase.auth.signOut();
  process.exit(failed > 0 ? 1 : 0);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
