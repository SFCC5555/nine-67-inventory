import { describe, expect, it } from "vitest";
import { parseCsv } from "./csv";

describe("parseCsv", () => {
  it("reads a header and rows, ignoring the BOM and normalizing header case", () => {
    const table = parseCsv("﻿SKU,On_Hand\nHK-001,146\nHK-002,477\n");
    expect(table.header).toEqual(["sku", "on_hand"]);
    expect(table.records).toEqual([
      { line: 2, values: { sku: "HK-001", on_hand: "146" } },
      { line: 3, values: { sku: "HK-002", on_hand: "477" } },
    ]);
  });

  it("handles quoted commas, escaped quotes and CRLF", () => {
    const table = parseCsv('sku,name\r\nHK-001,"Linen Tea Towel, Large"\r\nHK-002,"The ""Best"" Mug"\r\n');
    expect(table.records.map((r) => r.values.name)).toEqual(["Linen Tea Towel, Large", 'The "Best" Mug']);
  });

  it("keeps line numbers right when a quoted field spans lines, and skips blank lines", () => {
    const table = parseCsv('sku,name\nA,"two\nlines"\n\nB,plain');
    expect(table.records).toEqual([
      { line: 2, values: { sku: "A", name: "two\nlines" } },
      { line: 5, values: { sku: "B", name: "plain" } },
    ]);
  });

  it("fills missing trailing cells with empty strings", () => {
    expect(parseCsv("a,b,c\n1,2").records[0].values).toEqual({ a: "1", b: "2", c: "" });
  });

  it("returns an empty table for an empty file", () => {
    expect(parseCsv("")).toEqual({ header: [], records: [] });
  });
});
