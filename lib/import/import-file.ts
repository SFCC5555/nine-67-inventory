// One import = validate → write → record the batch. The Data sources screen (Excel tabs) and
// `npm run data:load` (CSV files) both end up in importTable, so they follow exactly the same rules.
import type { SupabaseClient } from "@supabase/supabase-js";
import { type CsvTable, parseCsv } from "./csv";
import { type Dataset, type RowError, validateTable } from "./datasets";
import { type ValidBatch, writeRows } from "./write";

export type ImportSummary = {
  dataset: Dataset;
  fileName: string;
  rowsOk: number;
  rowsFailed: number;
  errors: RowError[];
  warnings: string[];
};

const MAX_STORED_ERRORS = 100;

/** Imports a CSV file (used by the load script). */
export function importFile(supabase: SupabaseClient, input: { dataset: Dataset; fileName: string; text: string }) {
  return importTable(supabase, { dataset: input.dataset, fileName: input.fileName, table: parseCsv(input.text) });
}

/** Imports one table already read from a file (a CSV, or one tab of an Excel workbook). */
export async function importTable(
  supabase: SupabaseClient,
  input: { dataset: Dataset; fileName: string; table: CsvTable },
): Promise<ImportSummary> {
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) throw new Error("Sign in as an admin to import data");

  const validated = validateTable(input.dataset, input.table);
  // validateTable returned the rows for input.dataset, so the pair is a valid batch.
  const written = await writeRows(supabase, { dataset: input.dataset, rows: validated.rows } as ValidBatch);
  const errors = [...validated.errors, ...written.errors].sort((a, b) => a.line - b.line);

  const summary: ImportSummary = {
    dataset: input.dataset,
    fileName: input.fileName,
    rowsOk: written.written,
    rowsFailed: validated.rows.length - written.written + validated.errors.length,
    errors,
    warnings: written.warnings,
  };

  // The batch row is the import history (and, via a trigger, an audit entry). The hash identifies the content.
  const { error } = await supabase.from("import_batches").insert({
    dataset: input.dataset,
    file_name: input.fileName,
    file_hash: await sha256(JSON.stringify(input.table)),
    rows_ok: summary.rowsOk,
    rows_failed: summary.rowsFailed,
    errors: errors.slice(0, MAX_STORED_ERRORS),
    user_id: auth.user.id,
  });
  if (error) throw new Error(`Import saved but its history was not recorded: ${error.message}`);

  return summary;
}

async function sha256(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
