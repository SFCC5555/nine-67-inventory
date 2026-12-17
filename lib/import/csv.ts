// Minimal RFC 4180 CSV reader: quoted fields, escaped quotes (""), commas and line breaks inside quotes,
// CRLF or LF, leading UTF-8 BOM. No dependencies, so the same code runs in the browser and in scripts.

export type CsvRecord = { line: number; values: Record<string, string> };
export type CsvTable = { header: string[]; records: CsvRecord[] };

export function parseCsv(text: string): CsvTable {
  const rows = splitRows(text.replace(/^﻿/, ""));
  if (rows.length === 0) return { header: [], records: [] };

  const header = rows[0].cells.map((cell) => cell.trim().toLowerCase());
  const records: CsvRecord[] = [];
  for (const row of rows.slice(1)) {
    // Skip blank lines (common at the end of files saved by spreadsheets).
    if (row.cells.every((cell) => cell.trim() === "")) continue;
    const values: Record<string, string> = {};
    header.forEach((name, i) => {
      values[name] = row.cells[i] ?? "";
    });
    records.push({ line: row.line, values });
  }
  return { header, records };
}

/** Splits text into rows of cells, remembering the line where each row starts (1-based, for error messages). */
function splitRows(text: string): { line: number; cells: string[] }[] {
  const rows: { line: number; cells: string[] }[] = [];
  let cells: string[] = [];
  let cell = "";
  let inQuotes = false;
  let line = 1;
  let rowLine = 1;

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (inQuotes) {
      if (char === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (char === '"') {
        inQuotes = false;
      } else {
        if (char === "\n") line++;
        cell += char;
      }
    } else if (char === '"') {
      inQuotes = true;
    } else if (char === ",") {
      cells.push(cell);
      cell = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && text[i + 1] === "\n") i++;
      cells.push(cell);
      rows.push({ line: rowLine, cells });
      cells = [];
      cell = "";
      line++;
      rowLine = line;
    } else {
      cell += char;
    }
  }
  if (cell !== "" || cells.length > 0) {
    cells.push(cell);
    rows.push({ line: rowLine, cells });
  }
  return rows;
}
