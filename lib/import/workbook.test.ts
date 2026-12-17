import { readFileSync } from "node:fs";
import readExcelFile from "read-excel-file/node";
import writeExcelFile from "write-excel-file/node";
import { describe, expect, it } from "vitest";
import { parseCsv } from "./csv";
import { DATASETS, validateTable } from "./datasets";
import { cellText, datasetForSheet, README_SHEET, SHEET_NAMES, tableFromSheet, workbookSheets } from "./workbook";

// Read options used by the Data sources screen: numbers come back exactly as written.
const READ = { parseNumber: (s: string) => s };
// Excel rows and CSV lines are numbered the same here, but compare values only.
const withoutLine = <R extends { line: number }>(row: R) => ({ ...row, line: 0 });

describe("datasetForSheet", () => {
  it("matches tab names regardless of case, spacing or technical name", () => {
    expect(datasetForSheet("Supplier terms")).toBe("supplier_products");
    expect(datasetForSheet("  STOCK ")).toBe("inventory");
    expect(datasetForSheet("purchase_orders")).toBe("purchase_orders");
    expect(datasetForSheet(README_SHEET)).toBeNull();
    expect(datasetForSheet("Notes")).toBeNull();
  });
});

describe("tableFromSheet", () => {
  it("uses Excel row numbers as lines and turns cells into text", () => {
    const table = tableFromSheet([
      ["SKU", "On_Hand"],
      ["HK-001", "146"],
      [null, ""],
      ["HK-002", 7],
    ]);
    expect(table.header).toEqual(["sku", "on_hand"]);
    expect(table.records).toEqual([
      { line: 2, values: { sku: "HK-001", on_hand: "146" } },
      { line: 4, values: { sku: "HK-002", on_hand: "7" } },
    ]);
  });

  it("writes Excel dates and booleans the way the validator expects", () => {
    expect(cellText(new Date("2026-12-15T00:00:00Z"))).toBe("2026-12-15");
    expect(cellText(true)).toBe("true");
    expect(cellText(undefined)).toBe("");
  });
});

describe("workbook round trip", () => {
  it("the template has a Read me tab and one empty tab per dataset with its columns", async () => {
    const buffer = await writeExcelFile(workbookSheets({})).toBuffer();
    const sheets = await readExcelFile(buffer, READ);
    expect(sheets.map((s) => s.sheet)).toEqual([README_SHEET, ...DATASETS.map((d) => SHEET_NAMES[d])]);
    for (const { sheet, data } of sheets.slice(1)) {
      const dataset = datasetForSheet(sheet)!;
      expect(validateTable(dataset, tableFromSheet(data))).toEqual({ rows: [], errors: [] });
    }
  });

  it("the sample workbook reads back exactly as the CSV files", { timeout: 30_000 }, async () => {
    const sheets = await readExcelFile("public/samples/9-company-data.xlsx", READ);
    for (const { sheet, data } of sheets) {
      const dataset = datasetForSheet(sheet);
      if (!dataset) continue;
      const fromExcel = validateTable(dataset, tableFromSheet(data));
      const fromCsv = validateTable(dataset, parseCsv(readFileSync(`sample-data/${dataset}.csv`, "utf8")));
      expect(fromExcel.errors).toEqual([]);
      expect(fromExcel.rows.map(withoutLine)).toEqual(fromCsv.rows.map(withoutLine));
    }
  });
});
