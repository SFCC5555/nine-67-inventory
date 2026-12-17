// Builds the sample workbook (one tab per dataset) from the generated CSV files, with the same layout as the
// template. Saved in public/samples/ so the Data sources screen can offer it for download.
import { mkdirSync, readFileSync } from "node:fs";
import writeExcelFile from "write-excel-file/node";
import { parseCsv } from "../../lib/import/csv";
import { COLUMNS, DATASETS, type Dataset } from "../../lib/import/datasets";
import { workbookSheets } from "../../lib/import/workbook";

const OUT = "public/samples/9-company-data.xlsx";

async function main() {
  const rowsByDataset: Partial<Record<Dataset, string[][]>> = {};
  for (const dataset of DATASETS) {
    const { records } = parseCsv(readFileSync(`sample-data/${dataset}.csv`, "utf8"));
    rowsByDataset[dataset] = records.map((r) => COLUMNS[dataset].map((c) => r.values[c] ?? ""));
  }
  mkdirSync("public/samples", { recursive: true });
  await writeExcelFile(workbookSheets(rowsByDataset)).toFile(OUT);
  console.log(`Wrote ${OUT}`);
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
