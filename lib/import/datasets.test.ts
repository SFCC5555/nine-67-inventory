import { describe, expect, it } from "vitest";
import { parseCsv } from "./csv";
import { type Dataset, validateTable } from "./datasets";

const validate = <D extends Dataset>(dataset: D, csv: string) => validateTable(dataset, parseCsv(csv));

describe("validateTable", () => {
  it("converts valid rows to typed values", () => {
    const { rows, errors } = validate("products", 'sku,name,category,unit_price,is_active\nHK-001,"Towel, Large",Home,48.99,TRUE');
    expect(errors).toEqual([]);
    expect(rows).toEqual([{ sku: "HK-001", name: "Towel, Large", category: "Home", unit_price: 48.99, is_active: true, line: 2 }]);
  });

  it("reports missing columns once, on line 1", () => {
    expect(validate("inventory", "sku\nHK-001")).toEqual({
      rows: [],
      errors: [{ line: 1, message: "Missing column(s): on_hand" }],
    });
  });

  it("rejects bad cells with the line and field, and keeps the good rows", () => {
    const { rows, errors } = validate("inventory", "sku,on_hand\nA,10\nB,-3\nC,\nD,7.5\n,4");
    expect(rows.map((r) => r.sku)).toEqual(["A"]);
    expect(errors).toEqual([
      { line: 3, message: "on_hand must be a whole number" },
      { line: 4, message: "on_hand must be a whole number" },
      { line: 5, message: "on_hand must be a whole number" },
      { line: 6, message: "sku is required" },
    ]);
  });

  it("rejects duplicate keys within a file", () => {
    const { rows, errors } = validate("sales", "date,sku,channel,units\n2026-01-01,A,web,2\n2026-01-01,A,WEB,3");
    expect(rows).toHaveLength(1);
    expect(errors).toEqual([{ line: 3, message: "Duplicate of line 2 (2026-01-01 · A · web)" }]);
  });

  it("rejects impossible dates and unknown channels", () => {
    const { errors } = validate("sales", "date,sku,channel,units\n2026-02-30,A,web,1\n2026-03-01,A,phone,1");
    expect(errors).toEqual([
      { line: 2, message: "date is not a real date" },
      { line: 3, message: "channel must be retail or web" },
    ]);
  });

  it("allows only one primary supplier per product", () => {
    const csv = "sku,supplier_code,unit_cost,moq,case_pack,is_primary\nA,S1,1.00,10,6,true\nA,S2,1.20,10,6,true\nA,S3,1.10,10,6,false";
    const { rows, errors } = validate("supplier_products", csv);
    expect(errors).toEqual([{ line: 3, message: "A already has a primary supplier on line 2" }]);
    expect(rows.map((r) => r.supplier_code)).toEqual(["S1", "S3"]);
  });

  describe("purchase orders", () => {
    const head = "po_number,supplier_code,status,ordered_at,expected_at,received_at,sku,qty\n";

    it("accepts open orders with an empty received_at", () => {
      const { rows, errors } = validate("purchase_orders", head + "PO-1,S1,open,2026-12-01,2026-12-20,,A,100");
      expect(errors).toEqual([]);
      expect(rows[0].received_at).toBeNull();
    });

    it("checks status against received_at and the date order", () => {
      const { errors } = validate(
        "purchase_orders",
        head +
          "PO-1,S1,received,2026-12-01,2026-12-20,,A,100\n" +
          "PO-2,S1,open,2026-12-01,2026-11-20,,A,100\n" +
          "PO-3,S1,received,2026-12-01,2026-12-20,2026-11-30,A,100",
      );
      expect(errors).toEqual([
        { line: 2, message: "received_at must be set only when status is received" },
        { line: 3, message: "expected_at is before ordered_at" },
        { line: 4, message: "received_at is before ordered_at" },
      ]);
    });

    it("requires the same header on every line of a PO", () => {
      const { errors } = validate(
        "purchase_orders",
        head + "PO-1,S1,open,2026-12-01,2026-12-20,,A,100\nPO-1,S2,open,2026-12-01,2026-12-20,,B,50",
      );
      expect(errors).toEqual([{ line: 3, message: "PO-1: supplier, status or dates differ from line 2" }]);
    });
  });
});
