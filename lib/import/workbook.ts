// The Excel side of imports: one workbook, one tab per dataset, plus a "Read me" tab.
// Reading turns every tab back into the same text table the validator already checks, so the rules (and their
// tests) are shared with CSV. Writing builds the template and the sample workbook.
import type { Cell, Row } from "write-excel-file/universal";
import type { CsvTable } from "./csv";
import { DATASET_INFO } from "./catalog";
import { COLUMNS, DATASETS, type Dataset } from "./datasets";

export const SHEET_NAMES: Record<Dataset, string> = {
  suppliers: "Suppliers",
  products: "Products",
  supplier_products: "Supplier terms",
  inventory: "Stock",
  sales: "Sales",
  purchase_orders: "Purchase orders",
};

export const README_SHEET = "Read me";

/** Finds the dataset of a tab by its name (case and spacing ignored; the technical name also works). */
export function datasetForSheet(name: string): Dataset | null {
  const key = name.trim().toLowerCase().replace(/[\s_]+/g, " ");
  return DATASETS.find((d) => SHEET_NAMES[d].toLowerCase() === key || d.replace(/_/g, " ") === key) ?? null;
}

// ── Reading ─────────────────────────────────────────────────────────────────

/** A cell as read-excel-file returns it (numbers are kept as written: we pass parseNumber: (s) => s). */
export type SheetCell = string | number | boolean | Date | null | undefined;

/** Turns one tab (rows of cells, first row = column names) into a text table. Line = Excel row number. */
export function tableFromSheet(rows: SheetCell[][]): CsvTable {
  if (rows.length === 0) return { header: [], records: [] };
  const header = rows[0].map((cell) => cellText(cell).trim().toLowerCase());
  const records = [];
  for (let i = 1; i < rows.length; i++) {
    const cells = rows[i].map(cellText);
    if (cells.every((c) => c.trim() === "")) continue;
    const values: Record<string, string> = {};
    header.forEach((name, j) => {
      values[name] = cells[j] ?? "";
    });
    records.push({ line: i + 1, values });
  }
  return { header, records };
}

export function cellText(cell: SheetCell): string {
  if (cell === null || cell === undefined) return "";
  if (cell instanceof Date) return cell.toISOString().slice(0, 10); // Excel dates arrive as UTC midnight
  return String(cell);
}

// ── Writing ─────────────────────────────────────────────────────────────────

type Kind = "text" | "int" | "money" | "date" | "bool";

const KINDS: Record<string, Kind> = {
  quoted_lead_time_days: "int",
  unit_price: "money",
  unit_cost: "money",
  is_active: "bool",
  is_primary: "bool",
  moq: "int",
  case_pack: "int",
  on_hand: "int",
  units: "int",
  qty: "int",
  date: "date",
  ordered_at: "date",
  expected_at: "date",
  received_at: "date",
};

const WIDTHS: Record<Kind, number> = { text: 16, int: 12, money: 12, date: 13, bool: 11 };

/** One typed Excel cell from a text value, so numbers and dates behave like numbers and dates in Excel. */
function typedCell(column: string, value: string): Cell {
  if (value === "") return null;
  switch (KINDS[column] ?? "text") {
    case "int":
      return { value: Number(value), type: Number, format: "0" };
    case "money":
      return { value: Number(value), type: Number, format: "0.00" };
    case "date":
      return { value: new Date(`${value}T00:00:00Z`), type: Date, format: "yyyy-mm-dd" };
    case "bool":
      return { value: value === "true", type: Boolean };
    default:
      // "@" = text format, so Excel doesn't turn codes like 00123 into numbers.
      return { value, type: String, format: "@" };
  }
}

const HEADER_STYLE = { fontWeight: "bold", textColor: "#FFFFFF", backgroundColor: "#2F5D8A" } as const;

/** Workbook sheets: "Read me" first, then one tab per dataset with the given rows (text values). */
export function workbookSheets(rowsByDataset: Partial<Record<Dataset, string[][]>>) {
  const dataSheets = DATASETS.map((dataset) => {
    const columns = COLUMNS[dataset];
    const header: Row = columns.map((c) => ({ value: c, ...HEADER_STYLE }));
    const body: Row[] = (rowsByDataset[dataset] ?? []).map((row) => row.map((v, i) => typedCell(columns[i], v)));
    return {
      sheet: SHEET_NAMES[dataset],
      data: [header, ...body],
      columns: columns.map((c) => ({ width: c === "name" ? 32 : Math.max(WIDTHS[KINDS[c] ?? "text"], c.length + 4) })),
      stickyRowsCount: 1,
    };
  });
  return [readmeSheet(), ...dataSheets];
}

function readmeSheet() {
  const title: Row = [{ value: "9-inventory · data template", fontWeight: "bold", fontSize: 14 }];
  const notes: Row[] = [
    ["Fill in the tabs you want to update and upload this file in 9-inventory → Tools → Data sources."],
    ["Keep the first row of every tab (the column names) as it is. Tabs you leave empty are not changed."],
    ["Dates: 2026-12-15 or any Excel date. Yes/no columns: TRUE or FALSE. Codes (SKU, supplier) must match across tabs."],
    ["Uploading the same file again changes nothing; rows with problems are listed with their row number and skipped."],
  ];
  const tableHeader: Row = ["Tab", "What goes in it", "Columns", "Example row"].map((v) => ({ value: v, ...HEADER_STYLE }));
  const rows: Row[] = DATASETS.map((d) => [
    { value: SHEET_NAMES[d], fontWeight: "bold" },
    { value: DATASET_INFO[d].description, wrap: true },
    { value: COLUMNS[d].join(", "), wrap: true },
    { value: DATASET_INFO[d].example.map((v) => v || "(empty)").join(" | "), wrap: true },
  ]);
  return {
    sheet: README_SHEET,
    data: [title, [], ...notes, [], tableHeader, ...rows],
    columns: [{ width: 18 }, { width: 50 }, { width: 44 }, { width: 50 }],
    showGridLines: false,
  };
}
