// Design system reference: every token and component, rendered with the real code the app uses.
import type { Metadata } from "next";
import { Suspense, type ReactNode } from "react";
import { AgentPanel } from "@/components/agent/agent-panel";
import { AskButton } from "@/components/agent/ask-button";
import { AgentIcon, BagMark, BoxMark, Wordmark } from "@/components/brand/logos";
import { LocalTime } from "@/components/local-time";
import { Badge, type Tone } from "@/components/ui/badge";
import { Button, ButtonLink } from "@/components/ui/button";
import { BrandCard, Card, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Eyebrow } from "@/components/ui/eyebrow";
import { BackLink } from "@/components/ui/page-header";
import { Kpi } from "@/components/ui/kpi";
import { RowsSkeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { Table, Td, Th } from "@/components/ui/table";
import { requireUser } from "@/lib/auth";
import { formatDay } from "@/lib/dates";
import { formatDays, formatPercent, formatUsd } from "@/lib/format";
import { ToastDemo } from "./toast-demo";

export const metadata: Metadata = { title: "Design system" };

type Swatch = { name: string; className: string; hex: string; use: string };

// Class names are written in full so Tailwind finds them when it scans this file.
const NEUTRALS: Swatch[] = [
  { name: "canvas", className: "bg-canvas", hex: "#F4F6F8", use: "Page background" },
  { name: "surface", className: "bg-surface", hex: "#FFFFFF", use: "Cards and panels" },
  { name: "line", className: "bg-line", hex: "#DCE2E8", use: "Borders and dividers" },
  { name: "muted", className: "bg-muted", hex: "#4B5866", use: "Secondary text" },
  { name: "ink", className: "bg-ink", hex: "#1B2430", use: "Main text and main action buttons" },
];

const BRAND: Swatch[] = [
  { name: "steel", className: "bg-steel", hex: "#2F5D8A", use: "Hover borders, focus, active nav, links, selected" },
  { name: "steel-strong", className: "bg-steel-strong", hex: "#234A70", use: "Hover and pressed" },
  { name: "steel-soft", className: "bg-steel-soft", hex: "#EAF0F6", use: "Selected backgrounds" },
];

const ALERTS = [
  { name: "stockout", label: "Stock-out", text: "text-stockout", bg: "border-stockout", hex: "#B42318", use: "Will run out" },
  { name: "excess", label: "Excess", text: "text-excess", bg: "border-excess", hex: "#B54708", use: "Cash tied up in stock" },
  { name: "late", label: "Late PO", text: "text-late", bg: "border-late", hex: "#6941C6", use: "Supplier is late" },
  { name: "ok", label: "Healthy", text: "text-ok", bg: "border-ok", hex: "#067647", use: "Nothing to do" },
];

// Illustrative rows for the alert list pattern (values from the sample-data run of step 5).
const SAMPLE_ROWS: { tone: Tone; name: string; sku: string; why: string; usd: number }[] = [
  { tone: "stockout", name: "Photo Frame, Gold", sku: "GS-014", why: "Out of stock before Christmas; the next PO is late", usd: 54400 },
  { tone: "excess", name: "Planter Box, Large", sku: "OG-013", why: "Over 120 days of cover in the off-season", usd: 63000 },
  { tone: "late", name: "Gift Box, Gold", sku: "GS-010", why: "Supplier is late; margin is lost while waiting", usd: 18400 },
];

export default function DesignPage() {
  return (
    <Suspense fallback={<RowsSkeleton />}>
      <DesignContent />
    </Suspense>
  );
}

async function DesignContent() {
  await requireUser();

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-12">
      <header className="flex flex-col gap-2">
        <BackLink href="/ops/tools" label="Tools" />
        <Eyebrow>Tools · Design system</Eyebrow>
        <h1 className="font-display text-3xl sm:text-4xl">Design system</h1>
        <p className="max-w-2xl text-muted">
          Colors, type and components used across 9-inventory, rendered with the same code the app uses. Numbers
          below are illustrative.
        </p>
      </header>

      <Section title="Colors" note="Light mode only. Every text color passes 4.5:1 contrast on its background.">
        <SwatchGrid title="Neutrals" swatches={NEUTRALS} />
        <SwatchGrid title="Brand" swatches={BRAND} />
        <div className="flex flex-col gap-3">
          <h3 className="font-semibold">Alerts</h3>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {ALERTS.map((a) => (
              <div key={a.name} className={`flex flex-col gap-1 rounded-xl border bg-surface p-4 ${a.bg}`}>
                <span className={`font-semibold ${a.text}`}>{a.label}</span>
                <span className="font-mono text-xs text-muted">
                  {a.name} · {a.hex}
                </span>
                <span className="text-sm text-muted">{a.use}</span>
              </div>
            ))}
          </div>
        </div>
      </Section>

      <Section
        title="Typography"
        note="Bowlby One for the logo, page titles and the headline only (24px and up, never numbers). Inter for everything else. IBM Plex Mono for small labels."
      >
        <Card className="flex flex-col gap-5">
          <TypeRow spec="font-display · 36px">
            <span className="font-display text-4xl">Today</span>
          </TypeRow>
          <TypeRow spec="font-display · 24px">
            <span className="font-display text-2xl">22 products run out in 30 days</span>
          </TypeRow>
          <TypeRow spec="Inter 600 · 20px">
            <span className="text-xl font-semibold">Photo Frame, Gold</span>
          </TypeRow>
          <TypeRow spec="Inter 400 · 16px">
            <span>Out of stock before Christmas; the next purchase order is late.</span>
          </TypeRow>
          <TypeRow spec="Inter 400 · 14px · muted">
            <span className="text-sm text-muted">Order by Dec 18 from the primary supplier.</span>
          </TypeRow>
          <TypeRow spec="Eyebrow · mono 12px">
            <Eyebrow>USD at risk</Eyebrow>
          </TypeRow>
          <TypeRow spec="Inter 700 · tabular numbers">
            <span className="tabular flex flex-col text-right text-2xl font-bold">
              <span>$385,500</span>
              <span>$54,400</span>
              <span>$1,180</span>
            </span>
          </TypeRow>
        </Card>
      </Section>

      <Section
        title="Brand"
        note="The client is 9-company: its store is 9-shop, and 9-inventory is the ops app we built for it. Marks are knocked out and take the text color, so the same file works in black or white. UI icons stay flat line icons."
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <Card className="flex flex-col items-center gap-4">
            <BoxMark className="size-24" />
            <Wordmark app="inventory" size="lg" />
          </Card>
          <Card className="flex flex-col items-center gap-4">
            <BagMark className="size-24" />
            <Wordmark app="shop" size="lg" />
          </Card>
          <Card className="flex flex-col items-center gap-4">
            <AgentIcon className="size-24 text-ink" />
            <span className="inline-flex items-center gap-2 text-xl font-semibold">
              <AgentIcon className="size-10" /> Inventory Agent
            </span>
          </Card>
          {/* 9-shop: neutral background; blue appears in elements, always with white text (6.9:1) */}
          <Card className="flex flex-col items-center gap-4">
            <Wordmark app="shop" size="lg" />
            <span className="rounded-full bg-steel px-3 py-1 text-xs font-semibold text-white">Holiday gifts</span>
            <Button variant="brand">Add to cart</Button>
            <span className="text-center text-xs text-muted">Store elements: blue with white text, black on hover</span>
          </Card>
        </div>
      </Section>

      <Section title="Buttons" note="Black for the main action in ops, turning steel on hover. Brand (steel with white text, black on hover) for the store's actions. Steel marks interaction: hover borders, focus, links. 44px tall; pointer cursor on everything clickable.">
        <div className="flex flex-wrap items-center gap-3">
          <Button>Create order</Button>
          <Button variant="secondary">Export CSV</Button>
          <Button variant="ghost">See the math →</Button>
          <Button variant="brand">Add to cart</Button>
          <Button variant="danger">Reset demo</Button>
          <Button disabled>Disabled</Button>
          <Button size="sm" variant="secondary">
            Small
          </Button>
          <ButtonLink href="/ops" variant="secondary">
            Link styled as button
          </ButtonLink>
        </div>
      </Section>

      <Section title="Badges" note="The one-word reason of an alert: white with a colored border and text. Never color alone.">
        <div className="flex flex-wrap gap-2">
          <Badge tone="stockout" />
          <Badge tone="excess" />
          <Badge tone="late" />
          <Badge tone="ok" />
          <Badge tone="neutral">On order</Badge>
        </div>
      </Section>

      <Section title="KPI tiles" note="Two columns on phones, four on desktop.">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Kpi label="USD at risk" value={formatUsd(385500, { compact: true })} tone="stockout" hint="Next 30 days" />
          <Kpi label="Stock-outs" value="22" tone="stockout" hint="Next 30 days" />
          <Kpi label="Cash in excess" value={formatUsd(703472, { compact: true })} tone="excess" hint="On hand" />
          <Kpi label="Late POs" value="4" tone="late" hint="6 lines" />
        </div>
      </Section>

      <Section title="Cards and alert rows" note="The pattern of the Today list: badge and dollars, product, one-line reason.">
        <Card>
          <CardHeader eyebrow="Priorities" title="What needs you today" action={<Button size="sm" variant="ghost">See all</Button>} />
          <ul className="flex flex-col divide-y divide-line">
            {SAMPLE_ROWS.map((r) => (
              <li key={r.sku} className="flex flex-col gap-1.5 py-3 first:pt-0 last:pb-0">
                <div className="flex items-center justify-between gap-3">
                  <Badge tone={r.tone} />
                  <span className="tabular font-semibold">{formatUsd(r.usd)}</span>
                </div>
                <p className="font-semibold">
                  {r.name} <span className="font-normal text-muted">{r.sku}</span>
                </p>
                <p className="text-sm text-muted">{r.why}</p>
              </li>
            ))}
          </ul>
        </Card>
      </Section>

      <Section
        title="Featured cards and tables"
        note="Steel header with white text only for one or two business-story cards per screen (yearly value, Analytics) and for table headers. Daily work lists stay white so alert colors lead. Values are illustrative."
      >
        <div className="grid gap-3 lg:grid-cols-2">
          <BrandCard
            eyebrow="Estimated value a year"
            title={formatUsd(139400)}
            action={
              <a href="#" className="text-sm font-medium text-white underline underline-offset-4 hover:text-white/80">
                See the math
              </a>
            }
          >
            <dl className="flex flex-col divide-y divide-line text-sm">
              <ValueLine sign="+" label="Margin protected from stock-outs" value={38000} />
              <ValueLine sign="+" label="Carrying cost of excess stock avoided" value={108000} />
              <ValueLine sign="+" label="Planner time freed" value={23400} />
              <ValueLine sign="−" label="Yearly cost to run the app" value={30000} note="Our estimate, not a price" />
            </dl>
          </BrandCard>
          <Table caption="Products (illustrative)">
            <thead>
              <tr>
                <Th>Product</Th>
                <Th>Status</Th>
                <Th numeric>Days of cover</Th>
                <Th numeric>At risk</Th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <Td>Photo Frame, Gold</Td>
                <Td>
                  <Badge tone="stockout" />
                </Td>
                <Td numeric>4</Td>
                <Td numeric>{formatUsd(54400)}</Td>
              </tr>
              <tr>
                <Td>Planter Box, Large</Td>
                <Td>
                  <Badge tone="excess" />
                </Td>
                <Td numeric>126</Td>
                <Td numeric>{formatUsd(63000)}</Td>
              </tr>
              <tr>
                <Td>Dog Bed, Medium</Td>
                <Td>
                  <Badge tone="ok" />
                </Td>
                <Td numeric>38</Td>
                <Td numeric>{formatUsd(0)}</Td>
              </tr>
            </tbody>
          </Table>
        </div>
      </Section>

      <Section title="Empty states" note="Never a blank table. The good-news variant celebrates a clean list.">
        <div className="grid gap-3 md:grid-cols-2">
          <EmptyState good title="All clear" description="No stock-outs in the next 30 days. Nice work." />
          <EmptyState
            title="No products match"
            description="Try another category or clear the filters."
            action={<Button variant="secondary" size="sm">Clear filters</Button>}
          />
        </div>
      </Section>

      <Section
        title="Loading"
        note="Skeletons for whole areas (they keep the final layout). Spinners for short waits inside a control."
      >
        <RowsSkeleton rows={2} />
        <div className="flex flex-wrap items-center gap-6">
          <Spinner size="sm" />
          <Spinner />
          <Spinner size="lg" className="text-steel" />
          <Button disabled>
            <Spinner size="sm" label="Saving" /> Saving…
          </Button>
        </div>
      </Section>

      <Section title="Toasts" note="Short confirmation after an action, with a border in its meaning color. Above the tab bar on phones, bottom-right on desktop.">
        <ToastDemo />
      </Section>

      <Section
        title="Inventory Agent"
        note="The floating Ask button opens the agent: full screen on phones, side panel on desktop. Every answer can show the data it used. Conversation below is illustrative."
      >
        <div className="flex flex-wrap items-center gap-4">
          <AskButton floating={false} />
          <span className="text-sm text-muted">Floats bottom-right on every screen, above the mobile tab bar.</span>
        </div>
        <AgentPanel
          embedded
          messages={[
            { role: "user", text: "Which garden products have too much stock?" },
            {
              role: "agent",
              text: (
                <>
                  <strong>Planter Box, Large</strong> has the most cash tied up: over 120 days of cover in the off-season.
                  I&apos;d pause reorders until spring.
                </>
              ),
              dataUsed: [
                { label: "list_alerts(type: excess, category: garden)", detail: "Excess alerts, ranked by USD" },
                { label: "get_product(OG-013)", detail: "Stock, forecast and days of cover" },
              ],
            },
            { role: "user", text: "And what should I order today?" },
          ]}
          thinking="Checking stock and forecasts…"
          suggestions={["What runs out this week?", "Which suppliers are late?", "Explain the ROI"]}
        />
      </Section>

      <Section
        title="Formats"
        note="Business days are calendar dates (same for everyone). Timestamps show in the viewer's own time zone."
      >
        <Card>
          <dl className="grid grid-cols-1 gap-x-6 gap-y-3 text-sm sm:grid-cols-[12rem_1fr]">
            <FormatRow label="Money">{formatUsd(385500)}</FormatRow>
            <FormatRow label="Money, compact">{formatUsd(1430000, { compact: true })}</FormatRow>
            <FormatRow label="Days">{formatDays(33)}</FormatRow>
            <FormatRow label="Percent">{formatPercent(0.81)}</FormatRow>
            <FormatRow label="Business day">{formatDay("2026-12-18")}</FormatRow>
            <FormatRow label="Timestamp (your time)">
              <LocalTime iso="2026-12-16T14:30:00Z" />
            </FormatRow>
          </dl>
        </Card>
      </Section>
    </div>
  );
}

function Section({ title, note, children }: { title: string; note: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-5">
      <div className="flex flex-col gap-1 border-b border-line pb-3">
        <h2 className="text-xl font-semibold">{title}</h2>
        <p className="text-sm text-muted">{note}</p>
      </div>
      {children}
    </section>
  );
}

function SwatchGrid({ title, swatches }: { title: string; swatches: Swatch[] }) {
  return (
    <div className="flex flex-col gap-3">
      <h3 className="font-semibold">{title}</h3>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-5">
        {swatches.map((s) => (
          <div key={s.name} className="overflow-hidden rounded-xl border border-line bg-surface">
            <div className={`h-16 ${s.className}`} />
            <div className="flex flex-col gap-0.5 p-3">
              <span className="text-sm font-semibold">{s.name}</span>
              <span className="font-mono text-xs text-muted">{s.hex}</span>
              <span className="text-xs text-muted">{s.use}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function TypeRow({ spec, children }: { spec: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1 border-b border-line pb-4 last:border-0 last:pb-0 sm:flex-row sm:items-baseline sm:gap-6">
      <span className="w-48 shrink-0 font-mono text-xs text-muted">{spec}</span>
      {children}
    </div>
  );
}

function ValueLine({ sign, label, value, note }: { sign: "+" | "−"; label: string; value: number; note?: string }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2.5 first:pt-0 last:pb-0">
      <dt className="flex gap-2">
        <span aria-hidden="true" className="w-3 text-muted">
          {sign}
        </span>
        <span className="flex flex-col">
          {label}
          {note && <span className="text-xs text-muted">{note}</span>}
        </span>
      </dt>
      <dd className="tabular font-semibold">
        <span className="sr-only">{sign === "+" ? "plus" : "minus"} </span>
        {formatUsd(value)}
      </dd>
    </div>
  );
}

function FormatRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <dt className="text-muted">{label}</dt>
      <dd className="tabular font-medium">{children}</dd>
    </>
  );
}
