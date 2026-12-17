// Database tests: the real migrations on in-memory Postgres. Constraints, stock functions, and what each role
// can and cannot do (RLS + grants).

import { beforeEach, describe, expect, it } from "vitest";
import { createTestDb, isDenied, USERS } from "./test-db";

type TestDb = Awaited<ReturnType<typeof createTestDb>>;

// Small catalog shared by every test: one supplier, two products with stock.
async function seed(db: TestDb["db"]) {
  await db.exec(`
    insert into suppliers (code, name, city, country, quoted_lead_time_days) values ('S1', 'Fast', 'Denver', 'US', 10);
    insert into products (sku, name, category, unit_price) values ('P1', 'Mug', 'Home', 10.00), ('P2', 'Bowl', 'Home', 20.00);
    insert into supplier_products (product_id, supplier_id, unit_cost, moq, case_pack, is_primary) values (1, 1, 5, 10, 6, true);
    insert into inventory (product_id, on_hand) values (1, 5), (2, 1);
  `);
}

let t: TestDb;
beforeEach(async () => {
  t = await createTestDb();
  await seed(t.db);
});

const order = (key: string, lines: object[]) =>
  t.as("service_role", null, "select place_store_order($1, $2) as r", [key, JSON.stringify(lines)]);
const stockOf = async (productId: number) =>
  (await t.db.query<{ on_hand: number }>("select on_hand from inventory where product_id = $1", [productId])).rows[0].on_hand;

describe("constraints", () => {
  it.each([
    ["a second primary supplier", "insert into suppliers (code, name, city, country, quoted_lead_time_days) values ('S2', 'B', 'X', 'Y', 5); insert into supplier_products values (1, 2, 5, 10, 6, true, now())"],
    ["negative stock", "update inventory set on_hand = -1 where product_id = 1"],
    ["an unknown sales channel", "insert into sales_daily values (1, '2026-01-01', 'phone', 3)"],
    ["a received PO without received date", "insert into purchase_orders (po_number, supplier_id, status, ordered_at, expected_at) values ('PO1', 1, 'received', '2026-01-01', '2026-01-10')"],
    ["an unknown role", "update profiles set role = 'superuser'"],
    ["a second settings row", "insert into settings (id) values (false)"],
  ])("rejects %s", async (_, sql) => {
    await expect(t.db.exec(sql)).rejects.toThrow();
  });

  it("computes the adjustment delta in the database", async () => {
    await t.db.exec("insert into stock_adjustments (product_id, previous_qty, counted_qty, reason) values (1, 50, 42, 'cycle_count')");
    const { rows } = await t.db.query<{ delta: number }>("select delta from stock_adjustments");
    expect(rows[0].delta).toBe(-8);
  });
});

describe("views", () => {
  it("returns a full year of daily sales per product, channels summed and zero-filled", async () => {
    // Business date 2026-12-15: the window is 2025-12-15 … 2026-12-14 (365 days).
    await t.db.exec(`
      insert into sales_daily values (1, '2025-12-15', 'retail', 3), (1, '2025-12-15', 'web', 2),
                                     (1, '2026-12-14', 'web', 7), (1, '2026-12-15', 'web', 99), (1, '2025-12-14', 'web', 99);
    `);
    const { rows } = await t.db.query<{ product_id: number; first_day: Date; units: number[] }>(
      "select product_id, first_day, units from v_daily_sales order by product_id",
    );
    expect(rows).toHaveLength(2);
    expect(rows[0].first_day.toISOString().slice(0, 10)).toBe("2025-12-15");
    expect(rows[0].units).toHaveLength(365);
    expect([rows[0].units[0], rows[0].units[364]]).toEqual([5, 7]);
    expect(rows[0].units.reduce((s, u) => s + u, 0)).toBe(12); // days outside the window are left out
    expect(rows[1].units.every((u) => u === 0)).toBe(true);
  });

  it("measures supplier reliability from received POs and flags late open POs", async () => {
    await t.db.exec(`
      insert into purchase_orders (po_number, supplier_id, status, ordered_at, expected_at, received_at) values
        ('PO-1', 1, 'received', '2026-10-01', '2026-10-11', '2026-10-10'),
        ('PO-2', 1, 'received', '2026-11-01', '2026-11-11', '2026-11-15'),
        ('PO-3', 1, 'open',     '2026-11-20', '2026-12-09', null);
      insert into purchase_order_lines values (1, 1, 100), (2, 1, 100), (3, 2, 50);
    `);
    const perf = (await t.db.query("select on_time_rate, avg_actual_lead_time_days, avg_delay_days_when_late from v_supplier_performance")).rows[0];
    expect(perf).toEqual({ on_time_rate: "0.500", avg_actual_lead_time_days: "11.5", avg_delay_days_when_late: "4.0" });
    const inbound = (await t.db.query("select po_number, is_late, days_late from v_inbound")).rows;
    expect(inbound).toEqual([{ po_number: "PO-3", is_late: true, days_late: 6 }]); // business date 2026-12-15
  });
});

describe("place_store_order", () => {
  const KEY = "11111111-1111-1111-1111-111111111111";

  it("charges database prices, lowers stock and records the web sale", async () => {
    const result = await order(KEY, [{ product_id: 1, qty: 2 }, { product_id: 2, qty: 1 }]);
    expect(result.ok && result.rows[0].r).toMatchObject({ total: 40, duplicate: false });
    expect(await stockOf(1)).toBe(3);
    const sales = (await t.db.query("select product_id, units from sales_daily where channel = 'web' order by 1")).rows;
    expect(sales).toEqual([{ product_id: 1, units: 2 }, { product_id: 2, units: 1 }]);
  });

  it("is idempotent: the same key returns the same order without charging stock twice", async () => {
    await order(KEY, [{ product_id: 1, qty: 2 }]);
    const again = await order(KEY, [{ product_id: 1, qty: 2 }]);
    expect(again.ok && again.rows[0].r).toMatchObject({ duplicate: true });
    expect(await stockOf(1)).toBe(3);
  });

  it("never oversells and rolls back the whole order", async () => {
    const result = await order(KEY, [{ product_id: 1, qty: 1 }, { product_id: 2, qty: 2 }]);
    expect(result.ok).toBe(false);
    expect(!result.ok && result.error).toBe("insufficient_stock");
    expect(await stockOf(1)).toBe(5); // the first line was undone too
    expect((await t.db.query("select count(*)::int as n from store_orders")).rows[0]).toEqual({ n: 0 });
  });

  it.each([
    ["zero quantity", [{ product_id: 1, qty: 0 }]],
    ["an unknown product", [{ product_id: 999, qty: 1 }]],
    ["no lines", []],
  ])("rejects %s", async (_, lines) => {
    expect((await order(KEY, lines)).ok).toBe(false);
  });
});

describe("adjust_stock", () => {
  const adjust = (user: string | null, qty: number, reason = "cycle_count", note: string | null = null) =>
    t.as("authenticated", user, "select adjust_stock(1, $1, $2, $3) as r", [qty, reason, note]);

  it("records previous and counted quantity, reason, user and an audit entry", async () => {
    const result = await adjust(USERS.ops, 4, "damaged", "  one broken  ");
    expect(result.ok && result.rows[0].r).toMatchObject({ previous_qty: 5, counted_qty: 4, delta: -1 });
    expect(await stockOf(1)).toBe(4);
    const row = (await t.db.query("select reason, note, user_id from stock_adjustments")).rows[0];
    expect(row).toEqual({ reason: "damaged", note: "one broken", user_id: USERS.ops });
    const audit = (await t.db.query("select action, user_id from audit_log")).rows;
    expect(audit).toEqual([{ action: "stock_adjusted", user_id: USERS.ops }]);
  });

  it.each([
    ["without a profile", USERS.noProfile, 4, "cycle_count", "not_allowed"],
    ["with the same quantity", USERS.ops, 5, "cycle_count", "no_change"],
    ["with an unknown reason", USERS.ops, 4, "theft", "invalid_reason"],
    ["with a negative quantity", USERS.ops, -1, "other", "invalid_quantity"],
  ])("refuses an adjustment %s", async (_, user, qty, reason, error) => {
    const result = await adjust(user, qty, reason);
    expect(!result.ok && result.error).toBe(error);
  });
});

describe("set_primary_supplier", () => {
  beforeEach(async () => {
    await t.db.exec(`
      insert into suppliers (code, name, city, country, quoted_lead_time_days) values ('S2', 'Cheap', 'Austin', 'US', 20);
      insert into supplier_products (product_id, supplier_id, unit_cost, moq, case_pack, is_primary) values (1, 2, 4, 10, 6, false);
    `);
  });
  const setPrimary = (user: string | null, supplierId: number) =>
    t.as("authenticated", user, "select set_primary_supplier(1, $1)", [supplierId]);
  const primaries = async () =>
    (await t.db.query<{ supplier_id: number }>("select supplier_id from supplier_products where product_id = 1 and is_primary")).rows;

  it("moves the primary flag in one step, audited", async () => {
    expect((await setPrimary(USERS.admin, 2)).ok).toBe(true);
    expect(await primaries()).toEqual([{ supplier_id: 2 }]);
    const audits = (await t.db.query<{ n: number }>("select count(*)::int as n from audit_log where entity = 'supplier_products'")).rows[0].n;
    expect(audits).toBe(2);
  });

  it.each([
    ["an ops lead", USERS.ops, 2, "not_allowed"],
    ["a supplier that doesn't sell the product", USERS.admin, 99, "unknown_supplier_product"],
  ])("refuses %s and keeps the current primary", async (_, user, supplierId, error) => {
    const result = await setPrimary(user, supplierId);
    expect(!result.ok && result.error).toBe(error);
    expect(await primaries()).toEqual([{ supplier_id: 1 }]);
  });
});

describe("agent_questions", () => {
  const ask = (user: string, asUser = user) =>
    t.as("authenticated", asUser, `insert into agent_questions (user_id, question, page) values ('${user}', 'What runs out?', '/ops') returning id`);

  it("records a question signed as the asker and lets them finish it", async () => {
    const insert = await ask(USERS.ops);
    expect(insert.ok).toBe(true);
    const id = insert.ok ? insert.rows[0].id : 0;
    const done = await t.as("authenticated", USERS.ops,
      `update agent_questions set status = 'answered', tools = '["get_priority_list"]' where id = ${id}`);
    expect(done.ok && done.affected).toBe(1);
  });

  it("refuses a question signed as someone else", async () => {
    expect(isDenied(await ask(USERS.admin, USERS.ops))).toBe(true);
  });

  it("shows ops leads only their own questions; admins see all", async () => {
    await ask(USERS.ops);
    await ask(USERS.admin);
    const count = async (user: string) => {
      const r = await t.as("authenticated", user, "select count(*)::int as n from agent_questions");
      return r.ok ? r.rows[0].n : -1;
    };
    expect(await count(USERS.ops)).toBe(1);
    expect(await count(USERS.admin)).toBe(2);
  });

  it("rejects an empty or very long question", async () => {
    await expect(t.db.exec(`insert into agent_questions (user_id, question) values ('${USERS.ops}', '')`)).rejects.toThrow();
    await expect(t.db.exec(`insert into agent_questions (user_id, question) values ('${USERS.ops}', repeat('x', 1001))`)).rejects.toThrow();
  });
});

describe("value_snapshots", () => {
  const save = (user: string, signedAs = user) =>
    t.as("authenticated", user,
      `insert into value_snapshots (business_date, result, computed_by) values ('2026-12-15', '{}', '${signedAs}')`);

  it("lets staff store the analytics result signed as themselves, and everyone on staff read it", async () => {
    expect((await save(USERS.ops)).ok).toBe(true);
    const r = await t.as("authenticated", USERS.admin, "select count(*)::int as n from value_snapshots");
    expect(r.ok && r.rows[0].n).toBe(1);
  });

  it("refuses a result signed as someone else, and a second row", async () => {
    expect(isDenied(await save(USERS.ops, USERS.admin))).toBe(true);
    await save(USERS.ops);
    await expect(t.db.exec(`insert into value_snapshots (id, business_date, result) values (2, '2026-12-15', '{}')`)).rejects.toThrow();
  });
});

describe("reset_demo", () => {
  beforeEach(async () => {
    // Things a reviewer might leave behind: an alert decision, a stock count, a store order, changed settings.
    await t.as("authenticated", USERS.ops, "select adjust_stock(1, 3, 'cycle_count')");
    await order("00000000-0000-0000-0000-000000000001", [{ product_id: 1, qty: 1 }]);
    await t.db.exec(`
      insert into alert_actions (product_id, reason, status, user_id) values (1, 'excess', 'handled', '${USERS.ops}');
      update settings set service_level = 0.99, app_cost_per_year = 3000;
    `);
  });
  const count = async (table: string) => (await t.db.query<{ n: number }>(`select count(*)::int as n from ${table}`)).rows[0].n;

  it("lets an admin clear decisions, adjustments and store orders and restore default settings, audited", async () => {
    const r = await t.as("authenticated", USERS.admin, "select reset_demo() as r");
    expect(r.ok && r.rows[0].r).toEqual({ alert_actions: 1, stock_adjustments: 1, store_orders: 1 });
    for (const table of ["alert_actions", "stock_adjustments", "store_orders", "store_order_lines"]) expect(await count(table)).toBe(0);
    const s = (await t.db.query<{ service_level: string; app_cost_per_year: string }>("select service_level, app_cost_per_year from settings")).rows[0];
    expect([Number(s.service_level), Number(s.app_cost_per_year)]).toEqual([0.95, 30000]);
    expect(await count("audit_log where entity = 'demo'")).toBe(1);
  });

  it.each([
    ["an ops lead", "authenticated", USERS.ops],
    ["anyone signed out", "anon", null],
  ] as const)("refuses %s and changes nothing", async (_, role, user) => {
    const r = await t.as(role, user, "select reset_demo()");
    expect(r.ok).toBe(false);
    expect(await count("alert_actions")).toBe(1);
    expect(await count("store_orders")).toBe(1);
  });
});

describe("anon (not signed in)", () => {
  it.each([
    ["read tables", "select * from products"],
    ["read views", "select * from v_inbound"],
    ["place store orders directly", `select place_store_order(gen_random_uuid(), '[{"product_id":1,"qty":1}]')`],
    ["adjust stock", "select adjust_stock(1, 3, 'other')"],
    ["truncate tables", "truncate products"],
  ])("cannot %s", async (_, sql) => {
    expect(isDenied(await t.as("anon", null, sql))).toBe(true);
  });
});

describe("signed-in user without a profile", () => {
  it("sees no rows", async () => {
    const result = await t.as("authenticated", USERS.noProfile, "select * from products");
    expect(result.ok && result.rows).toEqual([]);
  });
});

describe("ops_lead", () => {
  const ops = (sql: string, params: unknown[] = []) => t.as("authenticated", USERS.ops, sql, params);

  it("reads tables and views", async () => {
    expect((await ops("select * from products")).ok).toBe(true);
    expect((await ops("select * from v_supplier_performance")).ok).toBe(true);
    expect((await ops("select * from v_daily_sales")).ok).toBe(true);
  });

  it("handles alerts signed as themselves", async () => {
    const result = await ops("insert into alert_actions (product_id, reason, status, user_id) values (1, 'excess', 'handled', $1)", [USERS.ops]);
    expect(result.ok).toBe(true);
  });

  it.each([
    ["change prices", "update products set unit_price = 0"],
    ["change settings", "update settings set excess_cover_days = 60, updated_by = auth.uid()"],
    ["overwrite stock directly", "update inventory set on_hand = 999"],
  ])("cannot %s (no rows changed)", async (_, sql) => {
    const result = await ops(sql);
    expect(result.ok && result.affected).toBe(0);
  });

  it.each([
    ["add products", "insert into products (sku, name, category, unit_price) values ('X', 'X', 'X', 1)"],
    ["sign an alert as someone else", `insert into alert_actions (product_id, reason, status, user_id) values (1, 'stockout', 'handled', '${USERS.admin}')`],
    ["write the audit log", "insert into audit_log (action, entity) values ('fake', 'x')"],
    ["bypass adjust_stock", "insert into stock_adjustments (product_id, previous_qty, counted_qty, reason) values (1, 5, 0, 'other')"],
    ["fake store orders", "insert into store_orders (idempotency_key, total) values (gen_random_uuid(), 0)"],
    ["import data", `insert into import_batches (dataset, file_name, file_hash, user_id) values ('products', 'a.csv', 'h', '${USERS.ops}')`],
    ["promote themselves to admin", "update profiles set role = 'admin'"],
  ])("cannot %s", async (_, sql) => {
    expect(isDenied(await ops(sql))).toBe(true);
  });
});

describe("admin", () => {
  const admin = (sql: string) => t.as("authenticated", USERS.admin, sql);
  const productAudits = async () =>
    (await t.db.query<{ n: number }>("select count(*)::int as n from audit_log where entity = 'products'")).rows[0].n;

  it("edits a price, and the change is audited with before and after", async () => {
    const edit = await admin("update products set unit_price = 12 where sku = 'P1'");
    expect(edit.ok && edit.affected).toBe(1);
    const audit = (await t.db.query<{ details: { before: { unit_price: number }; after: { unit_price: number } } }>(
      "select details from audit_log where entity = 'products'")).rows[0];
    expect([audit.details.before.unit_price, audit.details.after.unit_price]).toEqual([10, 12]);
  });

  it("re-importing identical data writes no audit rows", async () => {
    const upsert = "insert into products (sku, name, category, unit_price) values ('P1', 'Mug', 'Home', 10.00) on conflict (sku) do update set name = excluded.name, category = excluded.category, unit_price = excluded.unit_price";
    expect((await admin(upsert)).ok).toBe(true);
    expect(await productAudits()).toBe(0);
  });

  it("changes settings signed as themselves, not as someone else", async () => {
    const own = await admin("update settings set excess_cover_days = 90, updated_by = auth.uid()");
    expect(own.ok && own.affected).toBe(1);
    expect(isDenied(await admin("update settings set excess_cover_days = 80, updated_by = gen_random_uuid()"))).toBe(true);
  });

  it("records imports", async () => {
    const result = await admin(`insert into import_batches (dataset, file_name, file_hash, user_id) values ('products', 'a.csv', 'h', '${USERS.admin}')`);
    expect(result.ok).toBe(true);
  });

  it("cannot delete products", async () => {
    expect(isDenied(await admin("delete from products"))).toBe(true);
  });
});
