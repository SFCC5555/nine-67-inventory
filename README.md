# 9-inventory

Inventory intelligence for an operations lead: what needs action today, how much to reorder and from whom, and plain-
English questions over the data. Built for the Nine-67 prototype brief (fictional USD 80M consumer products company,
200 products, 15 suppliers).

**Live:** https://9-company.vercel.app (invite-only; test logins are sent with the submission).

## What it does
- **Today**: products ranked by dollars at risk (stock-out, excess stock, late supplier), one line of why and one of
  what to do; mark done or snooze. Key numbers, yearly value of the app and late deliveries on the side.
- **Products**: every product with its status, sales and days of cover; each one has a **reorder recommendation**
  (quantity, supplier, order-by and arrival dates, trade-offs against the alternatives) and a stock adjustment.
- **Ask the data**: Claude answers questions using read-only tools over the same numbers, cites what it used and links
  to the screen with the detail. Available on every page, aware of the page you're on.
- **Suppliers**: reliability from purchase-order history (on time, real vs quoted lead time), open and late orders.
- **Analytics**: ROI calculator, next-90-days projection (app vs the spreadsheet process) and a 12-month backtest.
- **Tools**: Excel/CSV import with row-level validation, planning settings with an impact preview, activity log,
  demo reset (admin) and the design system.

## Principles
- **Numbers come from code, not the LLM.** Forecast, safety stock, reorder quantities, supplier choice and priorities
  are deterministic TypeScript (`lib/inventory/`), unit-tested. The model only interprets and explains.
- **Agent tools are read-only and validated with zod.** No free-form SQL from the model (`lib/agent/`).
- **Security lives in the database.** Row-level security and explicit grants on every table, admin-only writes,
  audit log written by triggers. Secrets only on the server.

## Stack
Next.js 16 (App Router, Cache Components) · TypeScript · Tailwind CSS 4 · Supabase (Postgres, Auth, RLS) ·
Claude API (Claude Opus 5.5, tool calling) · Vitest · Vercel.

## Run it locally
```bash
npm install
cp .env.example .env.local          # fill in the Supabase URL and keys and the Anthropic API key
npx supabase link --project-ref <project-ref>
npx supabase db push                # apply supabase/migrations to your project
npm run user:create -- you@example.com admin "Your Name"   # password is asked hidden
npm run dev
```
Then sign in and import `public/samples/9-company-data.xlsx` from **Tools → Data sources** (or run
`npm run data:load -- you@example.com` to load the CSVs in `sample-data/`).

| Script | What it does |
|---|---|
| `npm test` | Unit, import, agent-tool and database tests (in-memory Postgres with the real migrations) |
| `npm run lint` / `npm run build` | Lint / production build |
| `npm run data:generate` | Regenerate the sample data (seeded, same data every run) |
| `npm run data:load` / `data:verify` | Load the sample CSVs as an admin / check what's in the database |
| `npm run user:create` | Create a staff account (`ops_lead` or `admin`) |
| `bash docs/api-security-tests.sh` | curl security tests against a deployment (copy to a `.local` file with real values first) |

## Docs
- [`docs/TECHNICAL_DESIGN.md`](docs/TECHNICAL_DESIGN.md): architecture, data model, calculations, decision log.
- [`docs/database.md`](docs/database.md): tables, policies, functions and what each role can do.
