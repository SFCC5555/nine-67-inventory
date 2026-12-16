import { describe, expect, it } from "vitest";
import { csvField, toCsv } from "./csv";
import { generateSampleData } from "./generate";
import { buildTables } from "./tables";

describe("csv", () => {
  it("quotes only fields that need it", () => {
    expect(csvField("Ceramic Mug")).toBe("Ceramic Mug");
    expect(csvField("Ceramic Mug, Set of 4")).toBe('"Ceramic Mug, Set of 4"');
    expect(csvField('12" Planter')).toBe('"12"" Planter"');
    expect(csvField(null)).toBe("");
    expect(csvField(42)).toBe("42");
  });

  it("writes a header and one line per row", () => {
    expect(toCsv(["a", "b"], [[1, "x,y"]])).toBe('a,b\n1,"x,y"\n');
  });
});

describe("buildTables", () => {
  const data = generateSampleData();
  const tables = new Map(buildTables(data).map((t) => [t.file, t]));

  it("produces the six import files", () => {
    expect([...tables.keys()]).toEqual([
      "suppliers.csv", "products.csv", "supplier_products.csv", "inventory.csv", "sales.csv", "purchase_orders.csv",
    ]);
  });

  it("exports one row per supplier and product", () => {
    expect(tables.get("suppliers.csv")!.rows).toHaveLength(15);
    expect(tables.get("products.csv")!.rows).toHaveLength(200);
    expect(tables.get("inventory.csv")!.rows).toHaveLength(200);
  });

  it("exports only days with sales, and the same total units as the simulation", () => {
    const rows = tables.get("sales.csv")!.rows;
    expect(rows.every((r) => (r[3] as number) > 0)).toBe(true);
    let simulated = 0;
    for (const s of data.inventory.sales.values()) simulated += [...s.web, ...s.retail].reduce((a, b) => a + b, 0);
    expect(rows.reduce((total, r) => total + (r[3] as number), 0)).toBe(simulated);
  });

  it("exports one row per purchase-order line, with an empty received date when open", () => {
    const rows = tables.get("purchase_orders.csv")!.rows;
    const lines = data.inventory.purchaseOrders.reduce((n, po) => n + po.lines.length, 0);
    expect(rows).toHaveLength(lines);
    for (const r of rows) expect(r[2] === "open" ? r[5] === null : typeof r[5] === "string").toBe(true);
  });

  it("never exports hidden fields", () => {
    const allColumns = buildTables(data).flatMap((t) => t.columns);
    for (const hidden of ["on_time_rate", "avg_delay_days", "cost_factor", "demand_weight", "slow_mover"]) {
      expect(allColumns).not.toContain(hidden);
    }
  });
});
