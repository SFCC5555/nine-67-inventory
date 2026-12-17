"use server";
// Imports one tab of the workbook. The browser already read and checked it to show problems early, but the
// server never trusts that: it checks the role, then validates every row again with the same code before writing.
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { refresh } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { MAX_IMPORT_BYTES } from "@/lib/import/catalog";
import { DATASETS } from "@/lib/import/datasets";
import { importFile, importTable, type ImportSummary } from "@/lib/import/import-file";
import { tableFromSheet } from "@/lib/import/workbook";
import { createClient } from "@/lib/supabase/server";

const input = z.object({
  dataset: z.enum(DATASETS),
  fileName: z.string().trim().min(1).max(255),
  // The tab as a JSON string of text rows: React refuses deeply nested arrays as action arguments, a string is fine.
  rowsJson: z.string().max(MAX_IMPORT_BYTES),
});

// First row = column names; the browser already turned Excel dates into YYYY-MM-DD.
const sheetRows = z.array(z.array(z.string().max(1000)).max(50)).min(1).max(300_000);

export type ImportResult = { ok: true; summary: ImportSummary } | { ok: false; error: string };

export async function importSheet(raw: z.input<typeof input>): Promise<ImportResult> {
  await requireAdmin();
  const unreadable = { ok: false, error: "This tab could not be read. Check it has column names in row 1." } as const;
  const parsed = input.safeParse(raw);
  if (!parsed.success) return unreadable;
  let json: unknown;
  try {
    json = JSON.parse(parsed.data.rowsJson);
  } catch {
    return unreadable;
  }
  const rowsParsed = sheetRows.safeParse(json);
  if (!rowsParsed.success) return unreadable;

  try {
    const { dataset, fileName } = parsed.data;
    const rows = rowsParsed.data;
    // Session client: RLS lets only admins write, even if the check above were ever removed.
    const supabase = await createClient();
    const summary = await importTable(supabase, { dataset, fileName, table: tableFromSheet(rows) });
    // New data: drop the stored Analytics result so the next visit recomputes it.
    await supabase.from("value_snapshots").delete().eq("id", 1);
    refresh();
    // Keep the response small: the screen shows the first problems; the import history keeps up to 100.
    return { ok: true, summary: { ...summary, errors: summary.errors.slice(0, 20) } };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Import failed." };
  }
}

export type ResetResult = { ok: true; message: string } | { ok: false; error: string };

/**
 * Reset the demo (admin): the database clears alert decisions, stock adjustments and store orders and restores
 * the default settings; then the sample files (shipped with the app, see next.config.ts) are imported again with
 * the same importer, which puts stock, prices, supplier terms, sales and orders back as they were.
 */
export async function resetDemo(): Promise<ResetResult> {
  await requireAdmin();
  const supabase = await createClient();
  const { error } = await supabase.rpc("reset_demo");
  if (error) {
    console.error("reset_demo failed", error.message);
    return { ok: false, error: error.message === "not_allowed" ? "Only admins can reset the demo." : "Could not reset. Try again." };
  }

  let failed = 0;
  for (const dataset of DATASETS) {
    const text = await readFile(join(process.cwd(), "sample-data", `${dataset}.csv`), "utf8");
    const summary = await importFile(supabase, { dataset, fileName: `Demo reset · ${dataset}.csv`, text });
    failed += summary.rowsFailed;
  }
  await supabase.from("value_snapshots").delete().eq("id", 1);
  refresh();
  return failed
    ? { ok: false, error: `Reset finished with ${failed} rows that could not be restored. See the import history.` }
    : { ok: true, message: "Demo data restored to the sample." };
}
