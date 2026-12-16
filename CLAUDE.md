# nine-67-inventory

Inventory intelligence app for an operations lead: priority view, plain-English questions over the data, and reorder
recommendations. Architecture, data model and plan: `docs/TECHNICAL_DESIGN.md` (source of truth; update it when the
build deviates).

## Stack
Next.js 16 (App Router) + TypeScript, Tailwind CSS, Supabase (Postgres, Auth, RLS), Claude API with tool calling,
Vercel.

## Design principles
- **Numbers come from code, not the LLM.** Days of cover, stock-out dates, reorder quantities and priority scores are
  computed deterministically (SQL or TypeScript) and unit-tested. The LLM interprets the question, calls read-only
  tools, and explains the result citing the data it used.
- Agent tools are read-only and validated (zod). No free-form SQL from the model.
- Secrets and the Claude API key live only on the server. Every page and API route requires a session; RLS on all tables.
- UI for a busy ops lead: the priority list is the home page, reasons are one short line, actions are obvious.
- Sample data must look real: seasonality, a few best-sellers, slow movers, suppliers with different lead times and
  reliability, some late purchase orders.

## Workflow
- Build step by step, validating each step before the next: setup → database → security → auth → design system →
  features → validation → docs and deploy.
- Explain the why of each change in 2–3 sentences; keep changes small and reviewable.
- Before using a library API, read the docs for the installed version: first the docs shipped in `node_modules`
  (Next.js 16: `node_modules/next/dist/docs/`; `proxy.ts` replaces `middleware.ts`), otherwise Context7 with the
  version from `package.json`.
- Done = builds, lint passes, tests pass, looks good on mobile.
- Never print or read `.env` values.

## Conventions
- **Schema as code**: Supabase CLI migrations in `supabase/migrations/` + `supabase/seed.sql`, applied with
  `supabase db push`, never edited in the dashboard. Tables and policies documented in `docs/database.md`.
- **Security**: RLS on every table plus explicit table GRANTs; secret key only in `lib/supabase/server.ts`;
  curl-based API security tests in `docs/api-security-tests.sh` (placeholders only; real values in a git-ignored
  `.local` copy).
- **Design system before features**: palette, type, spacing, reusable components (Button, Card, Badge, Table,
  Empty state, Skeleton, Toast), mobile-first, checked on a phone viewport from that step on.
- Unit tests (Vitest) for every calculation the app shows.
- Code comments in English, brief.
