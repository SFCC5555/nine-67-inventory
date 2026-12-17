"use client";
// One Excel workbook, one tab per dataset. Choosing the file reads and checks every tab right here (nothing is
// sent yet); "Import" then sends the tabs one by one, in dependency order, and the server checks them again.
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button, buttonClasses } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { useToast } from "@/components/ui/toast";
import { DATASET_INFO, MAX_IMPORT_BYTES, MAX_WORKBOOK_BYTES } from "@/lib/import/catalog";
import { DATASETS, type Dataset, type RowError, validateTable } from "@/lib/import/datasets";
import type { ImportSummary } from "@/lib/import/import-file";
import { cellText, datasetForSheet, README_SHEET, SHEET_NAMES, type SheetCell, tableFromSheet, workbookSheets } from "@/lib/import/workbook";
import { formatCount } from "@/lib/format";
import { type ImportResult, importSheet } from "./actions";

type TabCheck = { dataset: Dataset; sheet: string; rowsJson: string; validRows: number; errors: RowError[]; tooLarge: boolean };
type Checked = { fileName: string; tabs: Partial<Record<Dataset, TabCheck>>; ignored: string[] };
type TabStatus = "waiting" | "importing" | { summary: ImportSummary } | { error: string };

export function ImportPanel({ canImport }: { canImport: boolean }) {
  const toast = useToast();
  const [reading, setReading] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [checked, setChecked] = useState<Checked | null>(null);
  const [status, setStatus] = useState<Partial<Record<Dataset, TabStatus>>>({});
  const importing = Object.values(status).some((s) => s === "waiting" || s === "importing");

  async function onFile(file: File | undefined) {
    setProblem(null);
    setChecked(null);
    setStatus({});
    if (!file) return;
    if (!file.name.toLowerCase().endsWith(".xlsx")) return setProblem("Choose an Excel file (.xlsx). In Google Sheets: File → Download → Microsoft Excel.");
    if (file.size > MAX_WORKBOOK_BYTES) return setProblem("The file is larger than 15 MB. Split the sales history into two files, for example by year.");

    setReading(true);
    try {
      // Loaded only when needed, so the Excel reader isn't part of every page.
      const { default: readExcelFile } = await import("read-excel-file/browser");
      // parseNumber keeps numbers exactly as written (no floating-point surprises in prices).
      const sheets = await readExcelFile(file, { parseNumber: (s: string) => s });
      setChecked(checkWorkbook(file.name, sheets as { sheet: string; data: SheetCell[][] }[]));
    } catch {
      setProblem("This file could not be read as an Excel workbook. Open it in Excel and save it again as .xlsx.");
    } finally {
      setReading(false);
    }
  }

  async function onImport() {
    if (!checked) return;
    const toImport = DATASETS.filter((d) => {
      const tab = checked.tabs[d];
      return tab && tab.validRows > 0 && !tab.tooLarge;
    });
    setStatus(Object.fromEntries(toImport.map((d) => [d, "waiting"])));

    let saved = 0;
    let failed = 0;
    // One tab at a time, in order: products and suppliers must exist before the tabs that refer to them.
    for (const dataset of toImport) {
      setStatus((s) => ({ ...s, [dataset]: "importing" }));
      const result = await importSheet({ dataset, fileName: checked.fileName, rowsJson: checked.tabs[dataset]!.rowsJson }).catch(
        (): ImportResult => ({ ok: false, error: "The server could not be reached or stopped. Try this tab again." }),
      );
      if (result.ok) {
        saved += result.summary.rowsOk;
        failed += result.summary.rowsFailed;
        setStatus((s) => ({ ...s, [dataset]: { summary: result.summary } }));
      } else {
        failed += 1;
        setStatus((s) => ({ ...s, [dataset]: { error: result.error } }));
      }
    }
    toast(
      `${formatCount(saved)} rows imported${failed ? ` · ${formatCount(failed)} with problems` : ""}`,
      failed ? "error" : "success",
    );
  }

  async function downloadTemplate() {
    const { default: writeExcelFile } = await import("write-excel-file/browser");
    await writeExcelFile(workbookSheets({})).toFile("9-inventory-template.xlsx");
  }

  const readyTabs = checked ? DATASETS.filter((d) => (checked.tabs[d]?.validRows ?? 0) > 0 && !checked.tabs[d]?.tooLarge) : [];
  const finished = checked && Object.keys(status).length > 0 && !importing;
  const uploadDisabled = reading || importing || !canImport;

  return (
    <div className="flex flex-col gap-4 rounded-xl border border-line bg-surface p-4 sm:p-5">
      <div className="flex flex-col gap-1">
        <h2 className="font-semibold">Upload your workbook</h2>
        <p className="text-sm text-muted">
          One Excel file with a tab for each kind of data. Download the template to see the tabs and columns, or try
          the sample file.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        <label
          className={`${uploadDisabled ? buttonClasses({ variant: "primary" }).replace("hover:bg-steel", "") : buttonClasses({ variant: "primary" })} has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-steel ${uploadDisabled ? "opacity-50" : ""}`}
        >
          {reading ? (
            <>
              <Spinner size="sm" label="Reading file" /> Reading…
            </>
          ) : (
            "Choose Excel file"
          )}
          <input
            type="file"
            accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            className="sr-only"
            disabled={uploadDisabled}
            onChange={(e) => {
              void onFile(e.target.files?.[0]);
              e.target.value = ""; // allow choosing the same file again
            }}
          />
        </label>
        <Button variant="secondary" onClick={() => void downloadTemplate()}>
          Download template
        </Button>
        <a href="/samples/9-company-data.xlsx" download className={buttonClasses({ variant: "ghost" })}>
          Sample data file
        </a>
      </div>
      {/* Visible text, not a tooltip: phones can't hover a disabled button. */}
      {!canImport && (
        <p className="text-sm text-muted">
          Only admins can import data. You can still download the template and the sample file.
        </p>
      )}

      {problem && (
        <p role="alert" className="rounded-lg border border-stockout px-3 py-2 text-sm text-stockout">
          {problem}
        </p>
      )}

      {checked && (
        <div className="flex flex-col gap-3">
          <p className="text-sm">
            <span className="font-medium">{checked.fileName}</span>
            {finished ? " · import finished" : " · checked, nothing saved yet"}
          </p>
          <ol className="flex flex-col divide-y divide-line rounded-lg border border-line">
            {DATASETS.map((dataset, i) => (
              <TabRow key={dataset} step={i + 1} dataset={dataset} tab={checked.tabs[dataset]} status={status[dataset]} />
            ))}
          </ol>
          {checked.ignored.length > 0 && (
            <p className="text-xs text-muted">Not used (unknown tab names): {checked.ignored.join(", ")}</p>
          )}
          {readyTabs.length === 0 && !Object.values(checked.tabs).some((t) => t.errors.length > 0) && (
            <p role="status" className="rounded-lg border border-steel px-3 py-2 text-sm text-steel">
              The tabs in this file are empty, so there is nothing to import. Fill in at least one tab below the
              column names and upload it again.
            </p>
          )}
          {!finished && (
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => void onImport()} disabled={importing || readyTabs.length === 0}>
                {importing ? (
                  <>
                    <Spinner size="sm" label="Importing" /> Importing…
                  </>
                ) : (
                  `Import ${readyTabs.length} ${readyTabs.length === 1 ? "tab" : "tabs"}`
                )}
              </Button>
              {!importing && (
                <Button variant="secondary" onClick={() => setChecked(null)}>
                  Cancel
                </Button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/** Reads every tab into text cells and validates it, exactly as the server will. */
function checkWorkbook(fileName: string, sheets: { sheet: string; data: SheetCell[][] }[]): Checked {
  const tabs: Partial<Record<Dataset, TabCheck>> = {};
  const ignored: string[] = [];
  for (const { sheet, data } of sheets) {
    const dataset = datasetForSheet(sheet);
    if (!dataset) {
      if (sheet !== README_SHEET) ignored.push(sheet);
      continue;
    }
    const rows = data.map((row) => row.map(cellText));
    const { rows: valid, errors } = validateTable(dataset, tableFromSheet(rows));
    const rowsJson = JSON.stringify(rows);
    const tooLarge = rowsJson.length > MAX_IMPORT_BYTES;
    tabs[dataset] = { dataset, sheet, rowsJson, validRows: valid.length, errors, tooLarge };
  }
  return { fileName, tabs, ignored };
}

function TabRow({ step, dataset, tab, status }: { step: number; dataset: Dataset; tab?: TabCheck; status?: TabStatus }) {
  const info = DATASET_INFO[dataset];
  return (
    <li className="flex flex-col gap-2 p-3 sm:px-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          <span
            aria-hidden="true"
            className={`flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${tab ? "bg-ink text-white" : "border border-line text-muted"}`}
          >
            {step}
          </span>
          <span className={tab ? "font-medium" : "text-muted"}>{SHEET_NAMES[dataset]}</span>
        </div>
        <StatusText tab={tab} status={status} />
      </div>
      {!tab && <p className="pl-9 text-xs text-muted">{info.description}</p>}
      {tab?.tooLarge && (
        <p className="pl-9 text-sm text-stockout">This tab is too large to send at once. Split it into two files, for example by year.</p>
      )}
      <Problems
        errors={status && typeof status === "object" && "summary" in status ? status.summary.errors : (tab?.errors ?? [])}
        error={status && typeof status === "object" && "error" in status ? status.error : null}
        warnings={status && typeof status === "object" && "summary" in status ? status.summary.warnings : []}
      />
    </li>
  );
}

function StatusText({ tab, status }: { tab?: TabCheck; status?: TabStatus }) {
  if (!tab) return <span className="text-sm text-muted">Not in this file · stays as it is</span>;
  if (tab.validRows === 0 && tab.errors.length === 0) return <span className="text-sm text-muted">Empty · stays as it is</span>;
  if (status === "waiting") return <span className="text-sm text-muted">Waiting…</span>;
  if (status === "importing")
    return (
      <span className="inline-flex items-center gap-2 text-sm text-steel">
        <Spinner size="sm" label="Importing" /> Importing{tab.validRows > 20_000 ? " (can take a minute)" : "…"}
      </span>
    );
  if (status && typeof status === "object" && "error" in status) return <Badge tone="stockout">Not imported</Badge>;
  if (status && typeof status === "object" && "summary" in status) {
    const { rowsOk, rowsFailed } = status.summary;
    return (
      <span className="flex items-center gap-2 text-sm">
        <span className="tabular">
          {formatCount(rowsOk)} saved{rowsFailed ? ` · ${formatCount(rowsFailed)} skipped` : ""}
        </span>
        <Badge tone={rowsFailed ? "excess" : "ok"}>{rowsFailed ? "Done with problems" : "Done"}</Badge>
      </span>
    );
  }
  return (
    <span className="text-sm">
      <span className="tabular">{formatCount(tab.validRows)}</span> rows ready
      {tab.errors.length > 0 && (
        <>
          {" "}
          · <span className="tabular text-stockout">{formatCount(tab.errors.length)}</span> with problems
        </>
      )}
    </span>
  );
}

function Problems({ errors, error, warnings }: { errors: RowError[]; error: string | null; warnings: string[] }) {
  if (errors.length === 0 && !error && warnings.length === 0) return null;
  const shown = errors.slice(0, 5);
  return (
    <ul className="flex flex-col gap-1 pl-9 text-sm">
      {error && <li className="text-stockout">{error}</li>}
      {shown.map((e) => (
        <li key={`${e.line}-${e.message}`}>
          <span className="tabular font-mono text-xs text-muted">Row {e.line}</span> · {e.message}
        </li>
      ))}
      {errors.length > shown.length && <li className="text-muted">…and {formatCount(errors.length - shown.length)} more</li>}
      {warnings.map((w) => (
        <li key={w} className="text-excess">
          {w}
        </li>
      ))}
    </ul>
  );
}
