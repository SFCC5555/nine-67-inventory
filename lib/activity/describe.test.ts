import { describe as group, expect, it } from "vitest";
import { describe, type AuditRow, type Lookups } from "./describe";

const lookups: Lookups = {
  products: new Map([["108", { sku: "OG-013", name: "Planter Box, Large" }]]),
  suppliers: new Map([["15", { code: "SUP-15", name: "Coastal Value Imports" }]]),
};
const row = (over: Partial<AuditRow>): AuditRow => ({
  id: 1, user_id: "u1", action: "update", entity: "settings", entity_id: null, details: {}, created_at: "2026-12-17T06:51:05Z", ...over,
});

group("describe (audit rows as sentences)", () => {
  it("lists only the settings that changed, in plain units", () => {
    const a = describe(row({ details: {
      before: { service_level: 0.95, app_cost_per_year: 30000, excess_cover_days: 120, updated_at: "x" },
      after: { service_level: 0.99, app_cost_per_year: 3000, excess_cover_days: 120, updated_at: "y" },
    } }), lookups);
    expect(a).toMatchObject({ kind: "settings", href: "/ops/tools/settings" });
    expect(a.text).toBe("Changed settings: service level 95% → 99%; app cost $30,000 → $3,000");
  });

  it("names the product in a stock adjustment and links to it", () => {
    const a = describe(row({ action: "stock_adjusted", entity: "inventory", entity_id: "108", details: { before: 0, after: 27102, reason: "cycle_count" } }), lookups);
    expect(a.text).toBe("Adjusted stock of Planter Box, Large (OG-013): 0 → 27,102 (cycle count)");
    expect(a.href).toBe("/ops/products/OG-013");
  });

  it("tells snooze, done and reopen apart", () => {
    const snooze = { reason: "excess", status: "snoozed", product_id: 108, snoozed_until: "2026-12-22" };
    expect(describe(row({ action: "insert", entity: "alert_actions", details: { after: snooze } }), lookups).text)
      .toBe("Snoozed the excess stock alert on Planter Box, Large (OG-013) until Dec 22");
    expect(describe(row({ action: "insert", entity: "alert_actions", details: { after: { ...snooze, status: "handled" } } }), lookups).text)
      .toBe("Marked the excess stock alert on Planter Box, Large (OG-013) as done");
    expect(describe(row({ action: "delete", entity: "alert_actions", details: { before: snooze } }), lookups).text)
      .toBe("Reopened the excess stock alert on Planter Box, Large (OG-013)");
  });

  it("describes imports, supplier terms and store orders", () => {
    expect(describe(row({ action: "insert", entity: "import_batches", details: { after: { dataset: "purchase_orders", file_name: "data.xlsx", rows_ok: 832, rows_failed: 0 } } }), lookups).text)
      .toBe("Imported Purchase orders from data.xlsx: 832 rows saved, 0 rejected");
    expect(describe(row({ entity: "supplier_products", entity_id: "108", details: { before: { supplier_id: 15, unit_cost: 8.4, moq: 100 }, after: { supplier_id: 15, unit_cost: 8.9, moq: 100 } } }), lookups).text)
      .toBe("Changed terms of Planter Box, Large (OG-013) from Coastal Value Imports: cost $8.40 → $8.90");
    expect(describe(row({ user_id: null, action: "store_order", entity: "store_orders", entity_id: "7", details: { lines: [{ qty: 2 }, { qty: 1 }], total: 59.5 } }), lookups))
      .toMatchObject({ kind: "store", text: "Store order #7: 3 units, $59.50" });
    expect(describe(row({ user_id: null, action: "store_order", entity: "store_orders", entity_id: "3", details: { lines: [{ qty: 1 }], total: 64.49 } }), lookups))
      .toMatchObject({ text: "Store order #3: 1 unit, $64.49" });
  });
});
