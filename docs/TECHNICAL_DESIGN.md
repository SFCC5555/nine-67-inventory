# Technical Design · Inventory Intelligence

Status: **approved 2026-12-15**. Source of truth for the build; update it when the build deviates.

## 1. Problem and measurable outcome
A consumer products company (USD 80M revenue, 200 products, retail + own website, 15 suppliers) plans inventory in
spreadsheets. Best-sellers stock out (lost margin), slow movers tie up cash, and the team finds out too late.

The app is what the operations lead opens every morning. Success is measured with three numbers, all computed by code
from the data and shown in the app (section 6):

| Outcome | Metric |
|---|---|
| Fewer stock-outs | Gross margin protected (USD) and stock-out days avoided |
| Less cash tied up | Excess inventory value released (USD) and carrying cost avoided (USD/year) |
| Earlier decisions | Days of warning before each stock-out vs. when it happened |

ROI = (margin protected + carrying cost avoided + planner hours saved × hourly cost − app cost) ÷ app cost, with every
assumption visible and editable. All data is sample data; with the client's data the same calculations run on day one.

## 2. Users and roles
| Role | Can |
|---|---|
| `ops_lead` | See everything, mark alerts as handled/snoozed, adjust stock, ask questions, read the activity log. |
| `admin` | Everything above + import data, edit master data (section 3), thresholds and ROI assumptions. |
| Public shopper (no login) | Browse the store and place a simulated order. Never sees costs, suppliers or ops data. |

Roles live in `profiles.role`; RLS policies check it. Supplier and customer portals are out of scope (next steps).

## 3. Screens and flow
Mobile-first. Two areas with clearly different visual identity, so it is always obvious where you are:
- **Store** (public, `/shop`): a stand-in for the client's existing web store, so a live online sale can be shown
  flowing into Ops. Customer-facing, brand colors, "Staff sign in" link in the header.
- **Ops** (private, `/ops/*`): a calm, polished workspace the ops lead wants to open every morning: clean surfaces,
  one confident accent color, semantic colors that mean something (stock-out, excess, late supplier, healthy), clear
  type hierarchy and numbers that read at a glance. Bottom tab bar on phone, sidebar on desktop, "Store ↗" link in
  the header. `proxy.ts` protects everything under `/ops`; every page and server action checks session and role again.

`/` redirects to `/ops`, so the main link opens the product (sign-in first, then Today). Both roles land on `/ops`.

| Route | Who | Content |
|---|---|---|
| `/` | all | Redirects to `/ops` (to `/login` without a session). |
| `/shop` | public | Demo store catalog: price and availability band (In stock / Low / Out). Search by name or SKU, availability and category filters in the URL (`?q=&stock=&category=`), combined. |
| `/shop/[sku]` | public | Store product page: quantity and "Add to bag". |
| `/shop/bag` | public | The bag (kept in the browser): quantities, remove, "Place demo order" as one order (simulated, no payment data asked). Each order lowers stock and shows up in Ops. |
| `/login` | all | Email + password (invite-only, no sign-up). |
| `/ops` **Today** | ops_lead, admin | Headline sentence and "Data as of" date, KPI strip (USD at risk, stock-outs in next 30 days, cash in excess stock, late POs), priority list ranked by USD at risk and numbered (#1, #2…), one-line reason + one-line action, filter by reason (stock-out / excess / late supplier), "Show 15 more", actions: open, done, snooze 7 days, undo ("Done and snoozed" view). Late deliveries card per supplier. ("New since yesterday" badge: not built, see decision log.) |
| `/ops/products` | ops_lead, admin | All products: search (as you type), filter by category/status (incl. inactive), sort by USD at risk, cover or name; filters apply instantly and live in the URL; 25 per page. Desktop table with SKU and product columns pinned and the header sticky; cards on phones. |
| `/ops/products/[sku]` | ops_lead, admin | Days of cover, stock-out date, sales chart (12 months) + stock projection (90 days), inbound POs, **recommendation card** (quantity, supplier, arrival date, cost), **supplier comparison** (unit cost, effective lead time, on-time rate, MOQ, trade-off line), **Adjust stock** (counted quantity + required reason), and for admin **Edit** (price, active, primary supplier). Photo slot shows the category icon and name (the data has no photos). Inactive products keep their page (so they can be reactivated) but never raise alerts. No LLM on this page: every number comes from code. |
| `/ops/suppliers` | ops_lead (read), admin (edit) | Supplier watch: on-time rate and real vs. quoted lead time, late POs; admin edits quoted lead time and per-product cost, MOQ, case pack. |
| `/ops/analytics` | ops_lead, admin | Separate cards: ROI calculator (live assumptions; admin saves defaults), backtest (last 12 months), projection (next 90 days vs. the spreadsheet process), charts. |
| `/ops/tools` | ops_lead, admin | Hub for secondary screens: Data sources, Settings, Design system, Activity log, and "Planned" cards (e.g. user management). |
| `/ops/tools/data-sources` | admin | Upload one Excel workbook (a tab per dataset), template and sample workbook downloads, per-tab check before saving, per-tab result, import history. |
| `/ops/tools/settings` | admin | Thresholds (section 5) and service level. |
| `/ops/tools/design` | ops_lead, admin | Design system reference: tokens and every component, rendered with the app's code. |
| `/ops/tools/activity` | ops_lead, admin | Activity log: who did what and when (imports, stock adjustments, edits, alert actions, settings). |
| Ask panel | ops_lead, admin | On every ops screen (drawer on desktop, full screen on phone). Knows the current page, so "how many days of cover does this product have?" works on a product page. Shows the answer and a collapsible "data used". |

Main ops menu: **Today · Products · Suppliers · Analytics · Tools** (sidebar on desktop, 5-tab bar on phones), plus
the floating **Ask** button. Today also summarizes the yearly value, the most urgent products and late suppliers, each
linking to its section.

**Design system (step 6).** Brand: the client company is "9"; its store is **9-shop** and this app is **9-inventory**
(logos in `assets/brand/`, components in `components/brand/logos.tsx`). Light mode only. Neutral backgrounds; black
(`ink`) for main actions and "where you are" (active nav); steel blue `#2F5D8A` for interaction (hover borders, focus,
links) and for blue elements, which always carry white text (never black on blue: 2.3:1). Steel header bands only on
1–2 business-story cards per screen and on table headers; daily work lists stay white so alert colors lead. Alert
colors: stock-out red, excess amber, late supplier violet, healthy green, always with text, never color alone. Type:
Bowlby One for logo and page titles, Inter for everything else (tabular numbers), IBM Plex Mono for small labels.
Every text color passes 4.5:1. Components live in `components/ui/` and are shown at `/ops/tools/design`.

**Manual edits** are recorded, never silent: stock changes go through `stock_adjustments` (the user enters the counted
quantity; the system stores the difference, reason and user) and every edit is written to `audit_log`.

## 4. Data model
Single warehouse, USD. The demo runs on a fixed **business date** (`settings.business_date`, default `2026-12-15`) so
numbers are reproducible; store orders are recorded on that date.

| Table | Key columns | Notes |
|---|---|---|
| `profiles` | user_id (PK → auth.users), full_name, role | `ops_lead` \| `admin`. |
| `suppliers` | id, code (unique), name, city, country, quoted_lead_time_days | Real reliability is computed from PO history. |
| `products` | id, sku (unique), name, category, unit_price, is_active | 200 rows. |
| `supplier_products` | product_id, supplier_id (PK pair), unit_cost, moq, case_pack, is_primary | 1–2 suppliers per product. |
| `inventory` | product_id (PK), on_hand, updated_at | Current stock. Separate from `products`: changes constantly and becomes one row per warehouse later. |
| `stock_adjustments` | id, product_id, previous_qty, counted_qty, delta, reason (`cycle_count` \| `damaged` \| `returned` \| `other`), note, user_id, created_at | Manual stock changes; updates `inventory` in the same transaction. |
| `sales_daily` | product_id, sale_date, channel (`retail` \| `web`) (unique triple), units | ≈146k rows (365 × 200 × 2). |
| `purchase_orders` | id, po_number (unique), supplier_id, status (`open` \| `received` \| `cancelled`), ordered_at, expected_at, received_at | History + open orders. |
| `purchase_order_lines` | po_id, product_id (PK pair), qty | |
| `settings` | single row: business_date, thresholds, ROI assumptions | Editable by admin. |
| `alert_actions` | product_id, reason, status (`handled` \| `snoozed`), snoozed_until, user_id, created_at | Hides or postpones an alert. |
| `store_orders` | id, idempotency_key (unique), created_at, total | Simulated orders. |
| `store_order_lines` | order_id, product_id, qty, unit_price | |
| `import_batches` | id, dataset, file_name, file_hash, rows_ok, rows_failed, errors (jsonb), user_id, created_at | Import history. |
| `audit_log` | id, user_id, action, entity, entity_id, details (jsonb: before/after), created_at | Shown in the Activity log. |

Views: `v_supplier_performance` (on-time rate and actual average lead time from received POs), `v_inbound` (open
quantity per product, expected date, `is_late`).
Function: `place_store_order(idempotency_key, lines)`: one transaction that decrements stock only if enough is left
(`update … where on_hand >= qty`), inserts the order and adds the units to `sales_daily` (channel `web`).

## 5. Business logic (`lib/inventory/`, pure TypeScript, unit-tested)
Thresholds come from `settings` (defaults in brackets).

| Metric | Rule |
|---|---|
| Stock history | Daily stock isn't stored: rebuilt backwards from today (yesterday = today + sales − receipts). Days that ended at zero are "censored": sales there understate demand. |
| Seasonality | Per category (all its products together), one year of sales smoothed over 28 days ÷ yearly average. Category, not product: one product's year is mostly noise. |
| Daily demand | Level = average of sales ÷ season over the last 56 days, in-stock days only (120 days if none); forecast = level × season of each future day. Validated against the sample's hidden demand: ~8% error vs ~15–27% for the spreadsheet's 4-week average. |
| Demand variability | Std. dev. of seasonless weekly units, last 8 weeks without stock-outs (weekly because retailers order once a week); Poisson if fewer than 3 clean weeks. |
| Days of cover | Days today's stock lasts against the seasonal forecast (no inbound). |
| Stock-out date | Day-by-day projection: receipts first, then sales. Open POs arrive on their expected date; overdue ones are pushed by the supplier's average delay (7 days if never late), never before tomorrow. |
| Lead time | Supplier's real average (order → receipt) once it has 3+ received orders; otherwise the quoted one. |
| Safety stock | `z × weekly σ × √(lead_time / 7)`, z from service level [95 % → 1.645]. |
| Reorder quantity | `forecast over (lead_time + review period [30 d]) + safety stock − on_hand − inbound in that window`, raised to MOQ, rounded up to case pack. When the order is due later, computed as of the order-by date (stock projected for that morning, POs still to come), so quantity, cost and arrival are for that order. |
| When to order | Order-by date = first day stock (with open POs) runs out or dips below safety stock − lead time. Status: order now / order by date / on order (open POs already cover it) / no need. |
| Supplier choice | Primary if it arrives before the stock-out date; otherwise the cheapest that does; if none does, the fastest. Trade-off vs. the primary: extra cost, days sooner, units and margin saved. A product has at most one primary (enforced in the DB), not exactly one: with no primary, the same rule runs over its other suppliers and the card says so; with no supplier at all, the quantity is still computed (30-day lead time assumed, no MOQ/case pack) and the card asks to add one. |
| Priority (USD at risk) | Stock-out: margin lost if nothing changes, until a new order could arrive + review period. Excess: stock on hand beyond 120 days [threshold] of demand, at cost (cash tied up); USD = 25 %/year carrying cost [setting]; units on order shown apart. Late PO: margin lost while waiting (inside the stock-out figure, so not added to totals). Sorted by USD. |
| **Backtest** | Last 12 months: each real stock-out, its estimated lost margin, and the first day of the unbroken run of days on which the app (with what was known then, including POs open at the time) predicted it. Preventable = warned at least the fastest supplier's lead time ahead. |
| **Projection** | Next 90 days, same demand, two policies: the client's spreadsheet process (weekly review, 4-week average, quoted lead times, primary only) vs. following the app each day. Orders arrive after the real lead time in both. Difference = margin protected and average stock value reduced. Checked on the sample's hidden demand, not only on our forecast. |
| **ROI** | Section 1 formula, with assumptions from `settings`. Headline (conservative): margin protected and carrying cost avoided from the 90-day projection, annualized. Upside: the backtest's preventable margin (if every early warning had been acted on). |

Analytics value (`lib/inventory/analytics.ts`, ~3.5 s on 200 products) is stored in `value_snapshots` (one row) and
reused by Analytics, Today's "Yearly value" card and the agent. Recomputed when missing (an import deletes it), when
the business date changes, or the calculation code changes (a logic version stored with it); no manual button. ROI is not stored: it is recomputed from the stored value and the
current assumptions on every view, live in the calculator. With real data the projection runs on our forecast (the
only future we have); on the sample it is also checked against the hidden true demand in tests.

## 6. AI agent ("Ask the data")
- **Tool calling, not RAG**: data is structured, numbers come from `lib/inventory`, and Claude explains them.
- **Where it runs**: Messages API with a manual tool loop in our server (`lib/agent/run.ts`), not Managed Agents:
  short Q&A turns, tools must run with the user's session (RLS), no beta dependency for the loop.
- **Model**: Claude Opus 5.5 (`claude-opus-5-5`) at low effort (fast, short answers); server-side refusal fallback
  (`fallbacks: "default"`). System prompt and tools are identical on every request, so they are cached.
- **Tools** (`lib/agent/tools.ts`), read-only, zod-validated, pure functions over the same analysis the screens use:
  `get_priority_list`, `find_products` (incl. by supplier), `get_product_detail`, `list_stockout_risks`,
  `list_excess_stock`, `get_reorder_recommendation`, `get_supplier_performance`, `rank_products` (best-sellers /
  slow movers by units or revenue, same `salesTotals` as the Products "Best-selling" sort). Invalid input or an unknown SKU
  returns an error result the model can correct. No free-form SQL. `get_analytics_summary` answers ROI and backtest
  questions from the stored Analytics value.
- **Prompt** (`lib/agent/prompt.ts`): answer data questions only from tool results (never recompute), app and concept
  questions from a fixed guide to the app, say when the data doesn't answer, can't change anything (points to the
  screen that does), replies in the user's language. Current screen sent with each question ("this product" = the
  SKU of the product page); earlier turns sent as a short text recap (not replayed turns).
- **Route** `POST /api/agent`: session required, input validated, data read with the user's session, 30 questions
  per user per hour, max 6 tool rounds, answer streamed as JSON lines (tool used / text / done / error).
- **Traceability**: `agent_questions` stores who asked what, from which screen, which tools answered and the outcome.
- **UI**: Ask button on every ops screen (expands to "Ask the Inventory Agent" on desktop hover); panel with screen-
  aware suggestions, streamed answer, "Data used" per answer; the agent's glasses "read" while tools run.

## 7. Data import
- Datasets: suppliers, products, supplier_products, inventory, sales, purchase_orders (one row per PO line).
- Screen: **one Excel workbook** with a tab per dataset (Suppliers, Products, Supplier terms, Stock, Sales, Purchase
  orders) and a "Read me" tab. Missing or empty tabs leave that data unchanged; imports never delete. Google Sheets
  users download as `.xlsx`. The template (`write-excel-file`) has styled, frozen headers and typed cells.
- Flow: the browser reads the workbook (`read-excel-file`, numbers kept exactly as written, dates → YYYY-MM-DD) and
  validates every tab with the same zod rules as the server, so problems show before anything is saved. "Import"
  sends one tab at a time, in dependency order, as a JSON string to a server action (React rejects deeply nested
  arrays as action arguments). The server checks the admin role, validates every row again, resolves SKUs and
  supplier codes to ids and **upserts** by natural key (sku, supplier code, po_number, sku + date + channel) in chunks
  of 2,000 rows. Re-uploading the same file changes nothing, and the audit triggers log nothing.
- Limits: workbook up to 15 MB; each tab up to ~3.8 MB as sent (server actions allow 4 MB, Vercel 4.5 MB): about
  150k sales rows. Bigger histories are split by year.
- Result: rows saved, rows skipped with **Excel row number** and reason, warnings (e.g. products with no primary
  supplier); one `import_batches` row per tab (the import history).
- Code: `lib/import/` (csv, datasets = rules, write, import-file, workbook, catalog), shared by the screen and the
  scripts. `npm run data:load` imports the CSV files from the terminal (signs in as an admin; RLS applies);
  `npm run data:verify` prints row counts and audit entries (read-only).
- Sample data: `scripts/sample-data/` (seeded random, deterministic; `npm run data:generate`) writes one CSV per
  dataset to `sample-data/`. It simulates the client's current spreadsheet process day by day (weekly review, 4-week
  average, quoted lead times trusted, primary supplier only), so stock-outs, excess and late POs emerge from the
  process; the few planted demo scenarios live in `scenarios.ts`. Calibrated to USD 80M of sales and ~5 inventory turns.
  `npm run data:generate` also writes the sample workbook to `public/samples/9-company-data.xlsx` (downloadable).
  The initial load was done through the Data sources screen, as a client admin would.

## 8. Security and reliability
| Topic | Decision |
|---|---|
| Auth | Supabase Auth; `proxy.ts` redirects without session; every server action / route checks session and role again. |
| Secrets | Claude key and Supabase secret key only on the server (`lib/supabase/server.ts`). |
| RLS + GRANTs | RLS on every table. `authenticated` reads ops tables; writes only where the role allows (admin: settings, imports, master data edits; both: alert_actions, stock_adjustments). `anon` has no table access; the store goes through server code. |
| Input validation | zod on every server action, route and agent tool. |
| Rate limiting | Agent: 30 questions an hour per user. Store checkout: at most 10 units per product and 20 orders a minute across the store (counted in the database, so it works on serverless); login by Supabase Auth. |
| Race conditions | Store orders and stock adjustments change stock in one SQL transaction with a guard; unique constraints for alert actions and imports. |
| Idempotency | Imports upsert by natural key; store orders carry an idempotency key (double click = one order). |
| Timeouts | Claude calls with a timeout and a maximum number of tool rounds; within Vercel function limits. |
| Retries | Only on temporary Claude errors (429, 5xx), with backoff; never on validation errors. |
| Caching | None in v1 beyond Next defaults; 200 products compute fast and stale numbers are worse than slow ones. |
| Prompt injection | Imported text (e.g. product names) is treated as data; the agent has no write tools. |
| Audit | Every write (imports, stock adjustments, edits, alert actions, settings) logged in `audit_log` with before/after. |
| Tests | Vitest for every calculation; `docs/api-security-tests.sh` with curl (no session, wrong role, anon key, writes). |

## 9. Assumptions and trade-offs
- One warehouse; simple forecast (moving average × seasonality): good enough to rank, not a forecasting engine.
- Fixed business date for a reproducible demo.
- Time zones: business days (sales, POs, business date) are calendar days stored as `date` and computed as
  `YYYY-MM-DD` strings in UTC, so they read the same everywhere. Moments (audit log, store orders, adjustments) are
  `timestamptz` (stored in UTC) and shown in each viewer's own time zone by a small client component, because the
  server (Vercel) runs in UTC. Unit tests run in UTC-5 to catch off-by-one-day bugs.
- No real payments, no real supplier integration; POs are recommended, not sent.
- No user management screen yet: accounts are created with `npm run user:create`; the Activity log filters by
  person. Next: an admin-only Users page (role, joined, last sign-in through a definer function on `auth.users`).
- Polling and realtime are not needed: the ops view refreshes on navigation.
- Sample data is calibrated to the client's size (≈ USD 80M/year, 200 products, 15 suppliers) so the ROI is at scale.

## 10. Build plan (one commit per step)
1. Setup ✅ (Next.js 16, Tailwind, ESLint, Vitest).
2. Sample-data generator + templates (tests on data shape: Pareto, seasonality, late POs, no negative stock).
3. Database: migrations, RLS by role, GRANTs, `place_store_order`, stock adjustment function; `docs/database.md`.
4. Auth and roles: login, `proxy.ts`, server checks, test users (ops_lead, admin).
5. Business logic + unit tests (section 5).
6. Design system ✅: tokens, brand marks, Button, Card/BrandCard, Badge, KPI, Table, Field, Empty state, Skeleton,
   Spinner, Toast, agent panel look, navigation shell; reference page at `/ops/tools/design`; mobile check.
7. Import ✅: Excel workbook import screen, CSV load script, initial data load through the screen.
8. Today, products list and product detail (recommendation, stock adjustment, admin edit), alert actions ✅.
9. Ask the data ✅.
10. Analytics: backtest, projection, ROI ✅.
11. Suppliers screen ✅ and Tools hub: data sources ✅, settings ✅, activity log ✅.
12. Store: catalog, product page, simulated checkout ✅.
13. Validation: security tests, `/code-review`, mobile pass, check against requirements.
14. Deploy (Vercel connected from the start; final env check) and README.

## 11. Decision log
One line per decision that changed the design or deviated from it.

| Date | Decision | Why |
|---|---|---|
| 2026-12-15 | Two roles (`ops_lead`, `admin`) plus a public store; no supplier or retailer portals | Covers the brief and shows role-based security without multiplying screens; portals are next steps |
| 2026-12-15 | Tool calling, not RAG, for "Ask the data" | Data is structured; numbers must come from tested code, not from the model |
| 2026-12-15 | ROI from a backtest and a projection, not a staged before/after | A staged "after" would be invented; replaying the history with the app's rules is measurable |
| 2026-12-15 | Stock changes through `stock_adjustments`, never overwritten | Traceability, reversible mistakes, and a history that still balances |
| 2026-12-15 | Store at `/`, ops under `/ops` | Reviewer gets the login link; one `proxy.ts` rule protects every ops route |
| 2026-12-16 | Store moved to `/shop`; `/` redirects to `/ops` (supersedes the row above) | In real life the store is the client's own website and this app is a separate tool that reads its sales; `/` should open the product. Changed before the store was built, so it cost nothing |
| 2026-12-15 | History simulates the client's spreadsheet process instead of scripting outcomes | Stock-outs and excess emerge from the process, so the data is credible |
| 2026-12-15 | Calibrate on sold revenue (3 passes); accept ~6 % lost demand | The brief's USD 80M is revenue, not demand; each pass reshuffles the random path |
| 2026-12-15 | CSV with UTF-8 BOM; `.xlsx` workbook in step 7 | Excel with Spanish regional settings misreads plain CSV |
| 2026-12-16 | Imports run with the admin's session (RLS), not the secret key | The database itself refuses imports from non-admins, even if server code has a bug |
| 2026-12-16 | Audit log written by triggers and functions, never by app code | No code path can forget or fake an audit entry |
| 2026-12-16 | `adjust_stock` as SECURITY DEFINER (advisor warning accepted) | Ops users change stock only through it; the alternative is a direct update grant on `inventory` |
| 2026-12-16 | Database tests on in-memory Postgres (PGlite) with the real migrations | Security rules are tested on every `npm test`; true concurrency is tested against the real project later |
| 2026-12-16 | Invite-only accounts: public sign-up off, staff created with `npm run user:create` | Internal business data; the brief asks for a simple sign-in, and self sign-up would need a role-approval flow |
| 2026-12-16 | Menu: Today · Products · Suppliers · Analytics · Tools (supersedes "Today · Products · Analytics · Tools") | Suppliers and Analytics are daily/business views, not tools; mirrors the client-facing prototypes (Overview, Today, domain section, ROI); 5 tabs still fit a phone |
| 2026-12-16 | Branding "9": 9-shop (flat bag) and 9-inventory (isometric box); black main buttons, steel blue for interaction | Sober ops look that isn't the default "AI teal/indigo"; the 3D box tells the story "we added a dimension to their store" |
| 2026-12-16 | No blue backgrounds; blue elements always with white text | Black on steel blue is 2.3:1, below the 4.5:1 minimum |
| 2026-12-16 | Data sources = one Excel workbook with a tab per dataset, not one CSV per dataset | A non-technical admin keeps one file; a CSV template opened in Excel looked like plain text and confused users |
| 2026-12-16 | `read-excel-file` + `write-excel-file`, not SheetJS (`xlsx`) or ExcelJS | `xlsx` on npm is stuck at 0.18.5 with known vulnerabilities (fixes ship outside npm); ExcelJS unmaintained since 2024 and heavy |
| 2026-12-16 | Tabs sent as a JSON string, one server action call per tab | React refused the 64k-row nested array ("Maximum array nesting exceeded"); one call per tab keeps each request under the 4 MB limit |
| 2026-12-16 | Demand: category seasonality, 56-day seasonless level on in-stock days | The original "28-day average × seasonal factor" counted the season twice and treated stock-out days as low demand |
| 2026-12-16 | Alternative supplier: cheapest that arrives in time (not fastest) | Paying more for speed only helps if the cheaper one would be late |
| 2026-12-16 | Excess measured on stock on hand only | Open POs aren't paid yet and can be reduced; counting them flagged 88 of 200 products |
| 2026-12-17 | Analytics value stored in a one-row table, not recomputed per visit | ~3.5 s to compute; Next's in-memory cache doesn't persist across serverless instances; a stored row is fast, durable and explainable |
| 2026-12-17 | Projection on our forecast in production | Real data has no hidden "true" demand; the sample's tests check the app also wins on the true demand |
| 2026-12-17 | ROI calculator recomputes in the browser; only admins save defaults | Live what-if for the buyer; one shared default keeps Today's card consistent |
| 2026-12-17 | Store reads with the secret key on the server and returns only name, category, price and an availability band ("only N left" when ≤ 10) | Shoppers have no session; costs, suppliers and exact stock never leave the server. Available products listed first |
| 2026-12-17 | Store checkout throttled globally (20 orders a minute) instead of per IP | No IP stored; a database count works on serverless and is enough to stop a script from draining stock. Demo reset undoes any orders |
| 2026-12-17 | Reset demo = `reset_demo()` (definer, admin only) + re-import of the sample CSVs | App roles can't delete on purpose, so one audited function clears alert decisions, stock adjustments and store orders and restores default settings; the importer (upserts) restores stock, prices, terms, sales and POs. CSVs shipped with the route via `outputFileTracingIncludes`. Audit log kept |
| 2026-12-17 | Removed the Recalculate button | Every in-app data or settings change already marks the stored value stale, and a logic version recomputes it after a code change; a manual button only raised "do I need to press this?" |
| 2026-12-17 | Data sources and Settings visible to ops leads; only admins import or save | The ops lead can check where the data comes from and which settings are in use; they can preview a settings change (nothing saved) and ask an admin. Server actions and RLS still enforce the role |
| 2026-12-17 | Activity log reads audit_log for both roles, one plain sentence per row | Audit rows are raw before/after JSON; a pure, tested function turns them into "who changed what" with links. Read-only, filtered in SQL, latest 100 |
| 2026-12-17 | Settings saved after a before/after impact preview on the real data | A service level or threshold changes every screen; the admin sees alerts, risk and orders before committing |
| 2026-12-17 | Data date not editable in Settings | It is the last day of sales in the data; editing it alone would misalign history and forecasts |
| 2026-12-17 | Agent gets the settings in use with each question | Its guide no longer hardcodes 95% / 30 / 120 days, so explanations stay right after a change |
| 2026-12-17 | Supplier risk = dollars at risk on products where it is primary | Each product's risk is counted once, so the suppliers add up to Today's total |
| 2026-12-17 | "Order later" quantities computed as of the order-by date | Computed as of today they read "Order 0 … by Feb 17" for products whose open POs cover the near term (found on the top best-seller) |
| 2026-12-17 | Agent answers link to app screens; only `/ops` paths become links | Shows where the detail lives; model text can't send users to an outside site |
| 2026-12-17 | Saving ROI defaults takes a before → after confirmation, with "Restore original defaults" | Reviewers likely use the admin account; a slip would change the ROI everyone sees |
| 2026-12-17 | Agent on the Messages API with our own tool loop, not Managed Agents | Tools need the user's session (RLS); turns are short; no beta dependency; easy to explain |
| 2026-12-17 | Claude Opus 5.5 at low effort for the agent | Current recommended model; low effort keeps answers to 3–7 s; demo volume makes cost cents |
| 2026-12-17 | Agent tools are pure functions over the screens' analysis | The agent quotes exactly what the screens show; tools are unit-tested without the API |
| 2026-12-17 | Earlier turns sent as a text recap, not replayed assistant turns | Keeps each request small and avoids replaying thinking blocks across requests |
| 2026-12-17 | `agent_questions` table + 30 questions/hour per user | Traceability of the AI feature and a cap on spend from a shared demo link |
| 2026-12-17 | Answers rendered from plain text into React elements (lists, bold), never raw HTML | Model output can't inject markup into the page |
| 2026-12-17 | Screens read one cached analysis per request (`lib/data/inventory.ts` → `analyzeInventory`), with the user's session | Today, Products and the detail always show the same numbers; RLS applies to every read; ~0.7 s load + 0.3 s compute for 200 products |
| 2026-12-17 | `v_daily_sales` view returns a year of daily units per product as an array | One query instead of paging ~65k rows through the API |
| 2026-12-17 | "Data as of" = `settings.business_date`, not the calendar date | Every calculation counts from the last data load; using today's date would treat the missing days as zero sales |
| 2026-12-17 | Primary supplier changed through `set_primary_supplier` (one transaction) | Two updates from the app could leave a product without a primary if the second failed |
| 2026-12-17 | Inactive products analyzed but never alerted | Their page must still open so an admin can reactivate them; they stay out of Today and the totals |
| 2026-12-17 | Reasons and actions written by code (`lib/inventory/explain.ts`), unit-tested | Same principle as the numbers: the list never depends on the LLM, and every figure matches the detail page |
| 2026-12-17 | No product photos; photo slot with category icon and name | The sample data has none, and invented images would mislead; a real image URL can fill the same slot later |
| 2026-12-17 | Charts as server-rendered SVG, no chart library | Two simple charts; nothing extra shipped to the browser |
| 2026-12-17 | "New since yesterday" badge not built | Needs a stored snapshot of yesterday's alerts; with one fixed business date it would always be empty |
| 2026-12-16 | Projection compares the app with the spreadsheet process, not with "do nothing"; ROI headline is the conservative figure | Comparing with doing nothing inflates the benefit; the client already buys with a spreadsheet |
