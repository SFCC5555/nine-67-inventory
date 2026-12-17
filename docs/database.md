# Database

Supabase Postgres. Schema as code: migrations in `supabase/migrations/`, applied with `npx supabase db push --remote`,
never edited in the dashboard. An applied migration is never changed; fixes go in a new migration.

| Migration | Content |
|---|---|
| `20261216040640_create_core_tables.sql` | Tables, constraints, indexes, `updated_at` helper |
| `20261216045251_create_views_and_functions.sql` | Views and the two functions that change stock |
| `20261216045755_enable_rls_and_grants.sql` | RLS policies, explicit grants, audit triggers |

## Tables

| Table | Key | Purpose | Notable rules |
|---|---|---|---|
| `profiles` | `user_id` → `auth.users` | Name and role of each app user | `role` ∈ `ops_lead`, `admin` |
| `suppliers` | `id`, unique `code` | Supplier and quoted lead time | Lead time 1–365 days |
| `products` | `id`, unique `sku` | Catalog | Price ≥ 0 |
| `supplier_products` | `product_id` + `supplier_id` | Cost, MOQ and case pack per supplier | At most one primary per product (partial unique index) |
| `inventory` | `product_id` | Current stock | `on_hand` ≥ 0 |
| `sales_daily` | `product_id` + `sale_date` + `channel` | Units sold per day and channel | `channel` ∈ `retail`, `web`; natural key makes imports idempotent |
| `stock_adjustments` | `id` | Manual stock corrections | `delta` computed by the database; reason from a fixed list |
| `purchase_orders` | `id`, unique `po_number` | Purchase orders | Received ⇔ has `received_at`; dates in order |
| `purchase_order_lines` | `po_id` + `product_id` | Quantities per PO | Quantity > 0 |
| `settings` | single row (`id = true`) | Business date, thresholds, ROI assumptions | Ranges checked; only one row possible |
| `alert_actions` | `product_id` + `reason` | Latest decision on an alert | Snoozed ⇔ has `snoozed_until` |
| `store_orders` | `id`, unique `idempotency_key` | Simulated web orders | One order per key |
| `store_order_lines` | `order_id` + `product_id` | Lines of a store order | 1–100 units |
| `import_batches` | `id` | Import history and row errors | Dataset from a fixed list |
| `audit_log` | `id` | Who changed what, before/after | Written only by triggers and functions |

`value_snapshots` (step 10): one row (id = 1) with the Analytics result (backtest + projection) as JSON, its business
date, when and by whom it was computed. Staff read it; staff insert/update it signed as themselves; delete marks it
stale (imports, settings, supplier and product edits and stock adjustments do it) so the next visit recomputes.

`agent_questions` (step 9): one row per question to the Inventory Agent: user, question (1–1000 chars), screen, status
(`started` / `answered` / `failed` / `refused`), tools used. Ops leads read and update their own rows; admins read all.
The server counts a user's rows in the last hour to enforce the agent's hourly limit.

## Staff accounts

Invite-only: public sign-up is off in Supabase Auth. An account is created with
`npm run user:create -- <email> <ops_lead|admin> "<Full name>"` (password typed hidden), which creates the Auth user
already confirmed and its `profiles` row with the secret key; if the profile fails, the user is removed. A signed-in
account without a profile sees nothing and lands on `/no-access`.

## Views

All use `security_invoker = true`, so they apply the caller's RLS (a plain view would run with the owner's rights and
bypass it).

- `v_supplier_performance`: on-time rate, actual lead time and average delay per supplier, from received POs.
- `v_inbound`: open PO lines per product, with `is_late` / `days_late` against `settings.business_date`.
- `v_daily_sales`: one row per product with the last 365 days of units sold as an array (channels summed, days
  without sales filled with 0), ending the day before `settings.business_date`. Lets the app load a year of history
  for 200 products in one query instead of ~65k rows. Readable by `authenticated` and `service_role` (scripts).

## Functions

| Function | Called by | Runs as | What it guarantees |
|---|---|---|---|
| `place_store_order(key, lines)` | Server (`service_role`) | Caller | One transaction; same key → same order (idempotent); stock decremented with `where on_hand >= qty` so two buyers can't take the last unit; prices read from `products`, never from the client; sale added to `sales_daily` (web). |
| `adjust_stock(product, counted, reason, note)` | Signed-in users | Definer | Caller must have a profile; row locked; previous and counted quantity, reason and user recorded; audit entry written. |
| `set_primary_supplier(product, supplier)` | Admins | Caller | Clears the old primary and sets the new one in one transaction (a product never ends up half-changed); refuses non-admins and suppliers that don't sell the product; RLS still applies and the audit trigger logs both rows. |
| `app_role()` | RLS policies | Definer | Role of the current user, or null. |
| `write_audit()` | Triggers | Definer | Audit row with before/after. |
| `set_updated_at()` | Triggers | Caller | Moves `updated_at` only when the row really changed. |

Errors are raised with short codes (`insufficient_stock`, `invalid_lines`, `unknown_product`, `not_allowed`,
`no_change`, `invalid_reason`, `invalid_quantity`, `unknown_supplier_product`) that the app maps to user messages.

## Access model

"Expose new tables automatically" is off on the project, so every privilege is granted explicitly. RLS is enabled on
every table.

| Role | Reads | Writes |
|---|---|---|
| `anon` (not signed in) | Nothing | Nothing (no tables, views or functions). The public store goes through server code. |
| `authenticated` without a profile | Nothing (policies return no rows) | Nothing |
| `ops_lead` | Everything | `alert_actions` signed as themselves; stock only through `adjust_stock` |
| `admin` | Everything | Above + insert/update catalog, stock snapshots, sales and POs (imports, edits); settings and import batches signed as themselves |
| `service_role` (server, secret key) | Everything | Everything; bypasses RLS. Only in `lib/supabase/server.ts`. |

Not granted on purpose: deletes for any app role; writes to `stock_adjustments`, `store_*` and `audit_log`; changes to
`profiles` (a user cannot change their own role).

**Reset demo**: `reset_demo()` is SECURITY DEFINER and checks the caller is an admin before anything else; it
deletes alert decisions, stock adjustments, store orders and the stored Analytics value, restores the default
settings and writes one audit entry (`entity = 'demo'`). The app then re-imports the sample CSVs. Execute is
granted to `authenticated` only (anon can't call it); tests cover admin, ops lead and anon.

**Audit**: triggers log updates to products, suppliers, supplier_products and settings (only when something changed,
so re-importing the same file logs nothing), every alert action and every import batch. Stock adjustments and store
orders are logged by their functions.

## Accepted advisor warnings

`npx supabase db advisors --remote --type security` reports two warnings, both intentional:

| Warning | Why it stays |
|---|---|
| `adjust_stock` is SECURITY DEFINER and callable by signed-in users | It is the only way an ops user can change stock: it validates the profile, records the reason and audits. As SECURITY INVOKER it would need a direct `update` grant on `inventory`, which is weaker. |
| `app_role()` is SECURITY DEFINER and callable by signed-in users | It returns only the caller's own role. Moving it to a non-exposed schema is cleaner but adds no real protection today. |

## Tests

`npm test` runs `supabase/tests/database.test.ts`: the real migrations applied to an in-memory Postgres
([PGlite](https://pglite.dev)) with Supabase's roles stubbed. It covers constraints, views, both stock functions, the primary-supplier change, and
what `anon`, a user without profile, `ops_lead` and `admin` can and cannot do.

Not covered there: true concurrency (PGlite has a single connection). Two simultaneous orders for the last unit are
tested against the real project in the validation step.
