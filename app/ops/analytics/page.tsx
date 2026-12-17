// Analytics: what the app is worth a year (ROI calculator) and the evidence behind it: the 90-day projection
// against the client's spreadsheet process and the 12-month backtest. Numbers come from lib/inventory (tested).
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Badge } from "@/components/ui/badge";
import { Card, CardHeader } from "@/components/ui/card";
import { Kpi } from "@/components/ui/kpi";
import { PageHeader } from "@/components/ui/page-header";
import { RowsSkeleton } from "@/components/ui/skeleton";
import { Table, Td, Th } from "@/components/ui/table";
import { requireUser } from "@/lib/auth";
import { getValueSummary } from "@/lib/data/value";
import { formatDay } from "@/lib/dates";
import { formatCount, formatDays, formatPercent, formatUsd } from "@/lib/format";
import { BacktestChart } from "./backtest-chart";
import { RecalculateButton } from "./recalculate-button";
import { RoiCalculator } from "./roi-calculator";

export const metadata: Metadata = { title: "Analytics" };

const usd = (v: number) => formatUsd(v, { compact: true });
const TOP_EPISODES = 10;

export default function AnalyticsPage() {
  return (
    <div className="flex flex-col gap-8">
      <PageHeader eyebrow="Business value" title="Analytics" description="What the app is worth a year, and the evidence behind it." />
      {/* The first visit after new data computes the value (a few seconds). */}
      <Suspense fallback={<RowsSkeleton />}>
        <Content />
      </Suspense>
    </div>
  );
}

async function Content() {
  const user = await requireUser();
  const { value, computedAt, assumptions } = await getValueSummary();
  const { backtest, projection } = value;
  const s = backtest.summary;
  const { app, spreadsheet } = projection;

  return (
    <>
      <RoiCalculator
        basis={{ projection, backtest: { summary: { preventableMargin: s.preventableMargin } } }}
        saved={assumptions}
        isAdmin={user.role === "admin"}
      />

      <Card>
        <CardHeader eyebrow={`Next ${projection.days} days`} title="Following the app vs the spreadsheet process" />
        <p className="mb-4 max-w-3xl text-sm text-muted">
          Same demand (our forecast), two ways to buy: the current spreadsheet (weekly review, 4-week average, quoted
          lead times, primary supplier only) and following this app&apos;s recommendation every day. Orders arrive after
          each supplier&apos;s real lead time in both.
        </p>
        <div className="grid gap-6 md:grid-cols-2">
          <Compare label="Average stock value (cash tied up)" spreadsheet={spreadsheet.avgInventoryValue} app={app.avgInventoryValue} />
          <Compare label="Margin lost to stock-outs" spreadsheet={spreadsheet.lostMargin} app={app.lostMargin} />
        </div>
        <p className="mt-4 text-xs text-muted">
          Most stock-outs in the next weeks can&apos;t be avoided by either process: orders placed today arrive after them.
          The difference grows as the app&apos;s earlier orders land.
        </p>
      </Card>

      <Card>
        <CardHeader eyebrow="Last 12 months" title="Would the app have seen the stock-outs coming?" />
        <p className="mb-4 max-w-3xl text-sm text-muted">
          We replayed last year day by day, with only what was known each morning (stock, sales so far, orders open then),
          and asked when the app would first have warned about each real stock-out.
        </p>
        <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Kpi label="Stock-outs" value={formatCount(s.stockouts)} hint={`${usd(s.lostMargin)} margin lost`} tone="stockout" />
          <Kpi
            label="Seen coming"
            value={formatCount(s.warned)}
            hint={`${s.stockouts ? formatPercent(s.warned / s.stockouts) : "0%"} · ${formatDays(Math.round(s.avgWarningDays))} ahead on average`}
          />
          <Kpi label="Preventable" value={formatCount(s.preventable)} hint={`${usd(s.preventableMargin)} · warned before the lead time`} tone="ok" />
        </div>
        <BacktestChart episodes={backtest.episodes} from={backtest.from} to={value.businessDate} />

        <h3 className="mt-6 mb-2 text-sm font-semibold">Costliest stock-outs</h3>
        {/* Desktop table */}
        <div className="hidden md:block">
          <Table>
            <thead>
              <tr>
                <Th>Product</Th>
                <Th>Started</Th>
                <Th numeric>Days out</Th>
                <Th numeric>Margin lost</Th>
                <Th>First warning</Th>
                <Th>Preventable</Th>
              </tr>
            </thead>
            <tbody>
              {backtest.episodes.slice(0, TOP_EPISODES).map((e) => (
                <tr key={`${e.sku}-${e.start}`} className="group hover:bg-canvas">
                  <Td wrap>
                    <Link href={`/ops/products/${e.sku}`} className="font-medium hover:text-steel">
                      {e.name}
                    </Link>{" "}
                    <span className="font-mono text-xs text-muted">{e.sku}</span>
                  </Td>
                  <Td>{formatDay(e.start)}</Td>
                  <Td numeric>{formatCount(e.days)}</Td>
                  <Td numeric>{usd(e.lostMargin)}</Td>
                  <Td>{e.firstWarning ? `${formatDay(e.firstWarning, { year: false })} · ${formatDays(e.warningDays)} ahead` : "Not seen"}</Td>
                  <Td>
                    <Badge tone={e.preventable ? "ok" : "neutral"}>{e.preventable ? "Yes" : "No"}</Badge>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        </div>
        {/* Phone cards */}
        <ul className="flex flex-col gap-2 md:hidden">
          {backtest.episodes.slice(0, TOP_EPISODES).map((e) => (
            <li key={`${e.sku}-${e.start}`} className="rounded-lg border border-line p-3 text-sm">
              <div className="flex items-start justify-between gap-3">
                <Link href={`/ops/products/${e.sku}`} className="font-medium hover:text-steel">
                  {e.name} <span className="font-mono text-xs text-muted">{e.sku}</span>
                </Link>
                <span className="tabular font-semibold">{usd(e.lostMargin)}</span>
              </div>
              <p className="mt-1 text-muted">
                {formatDay(e.start)} · {formatDays(e.days)} out ·{" "}
                {e.firstWarning ? `warned ${formatDays(e.warningDays)} ahead` : "not seen"}
              </p>
              <Badge tone={e.preventable ? "ok" : "neutral"} className="mt-2">
                {e.preventable ? "Preventable" : "Not preventable"}
              </Badge>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-muted">
          Preventable = warned at least as many days ahead as the fastest supplier&apos;s lead time. Margin lost is the
          forecast demand not served while out of stock.
        </p>
      </Card>

      <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-muted">
        <p>
          Calculated {new Date(computedAt).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/New_York", timeZoneName: "short" })} ·
          data as of {formatDay(value.businessDate)}. Recalculated automatically after an import.
        </p>
        <RecalculateButton />
      </div>
    </>
  );
}

function Compare({ label, spreadsheet, app }: { label: string; spreadsheet: number; app: number }) {
  const max = Math.max(spreadsheet, app, 1);
  const diff = spreadsheet - app;
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-sm font-medium">{label}</p>
        <p className={`tabular text-sm font-semibold ${diff > 0 ? "text-ok" : "text-muted"}`}>
          {diff > 0 ? `${usd(diff)} less (−${formatPercent(diff / spreadsheet)})` : "No difference"}
        </p>
      </div>
      {[
        ["Spreadsheet", spreadsheet, "bg-line"],
        ["This app", app, "bg-steel"],
      ].map(([name, v, color]) => (
        <div key={name as string} className="flex items-center gap-3 text-sm">
          <span className="w-24 shrink-0 text-muted">{name}</span>
          <div className="h-3 flex-1 rounded-full bg-canvas">
            <div className={`h-3 rounded-full ${color}`} style={{ width: `${((v as number) / max) * 100}%` }} />
          </div>
          <span className="tabular w-16 shrink-0 text-right font-medium">{usd(v as number)}</span>
        </div>
      ))}
    </div>
  );
}
