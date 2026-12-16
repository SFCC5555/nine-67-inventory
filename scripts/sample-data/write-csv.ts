// Entry point: `npm run data:generate` writes the sample CSV files to sample-data/.

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { toCsv } from "./csv";
import { generateSampleData, soldRevenue } from "./generate";
import { buildTables } from "./tables";

const outDir = join(process.cwd(), "sample-data");
mkdirSync(outDir, { recursive: true });

const data = generateSampleData();
for (const table of buildTables(data)) {
  // UTF-8 BOM so Excel on Windows shows accents correctly (e.g. "León"); the importer must strip it.
  writeFileSync(join(outDir, table.file), `﻿${toCsv(table.columns, table.rows)}`);
  console.log(`${table.file.padEnd(24)} ${String(table.rows.length).padStart(7)} rows`);
}
console.log(`Business date ${data.businessDate} · sold revenue USD ${Math.round(soldRevenue(data)).toLocaleString("en-US")}`);
