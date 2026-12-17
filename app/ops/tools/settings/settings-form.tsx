"use client";
// Planning settings form. Saving takes two steps: "Preview impact" runs the analysis with the new values on the
// real data and shows before → after; then "Confirm and save". Same pattern as the ROI defaults.
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { formatCount, formatUsd } from "@/lib/format";
import type { ImpactSummary, PlanningSettings } from "@/lib/inventory/impact";
import { previewSettings, saveSettings } from "./actions";

const DEFAULTS: PlanningSettings = { serviceLevel: 0.95, reviewDays: 30, excessDays: 120 };
const SERVICE_LEVELS = [0.9, 0.95, 0.975, 0.99];

const selectClass =
  "ui-select min-h-11 rounded-lg border border-line bg-surface px-3 text-base font-normal text-ink hover:border-steel";

const pct = (v: number) => `${Math.round(v * 1000) / 10}%`;

const ROWS: { key: keyof ImpactSummary; label: string; money?: boolean }[] = [
  { key: "alerts", label: "Alerts on Today" },
  { key: "usdAtRisk", label: "Dollars at risk", money: true },
  { key: "stockoutsNext30Days", label: "Stock-outs in the next 30 days" },
  { key: "cashInExcess", label: "Cash in excess stock", money: true },
  { key: "ordersToPlaceNow", label: "Orders to place now" },
  { key: "orderValueNow", label: "Value of those orders", money: true },
];

// Number fields are kept as typed text, so the input never shows "0100" or jumps while editing.
type Draft = { serviceLevel: number; reviewDays: string; excessDays: string };
const toDraft = (s: PlanningSettings): Draft => ({ serviceLevel: s.serviceLevel, reviewDays: String(s.reviewDays), excessDays: String(s.excessDays) });
const fromDraft = (d: Draft): PlanningSettings => ({ serviceLevel: d.serviceLevel, reviewDays: Number(d.reviewDays), excessDays: Number(d.excessDays) });

export function SettingsForm({ saved, canSave }: { saved: PlanningSettings; canSave: boolean }) {
  const toast = useToast();
  const [draft, setDraft] = useState(() => toDraft(saved));
  const [impact, setImpact] = useState<{ before: ImpactSummary; after: ImpactSummary } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const values = fromDraft(draft);
  const changed = JSON.stringify(values) !== JSON.stringify(saved);
  const isDefault = JSON.stringify(saved) === JSON.stringify(DEFAULTS);

  const edit = (next: Partial<Draft>) => {
    setImpact(null);
    setError(null);
    setDraft((d) => ({ ...d, ...next }));
  };
  const preview = (v = values) =>
    startTransition(async () => {
      const r = await previewSettings(v);
      if (r.ok) setImpact({ before: r.before, after: r.after });
      else setError(r.error);
    });
  const save = () =>
    startTransition(async () => {
      const r = await saveSettings(values);
      toast(r.ok ? r.message : r.error, r.ok ? "success" : "error");
      if (r.ok) setImpact(null);
    });

  return (
    <form className="flex flex-col gap-5" onSubmit={(e) => e.preventDefault()}>
      {!canSave && (
        <p className="rounded-lg bg-canvas px-3 py-2 text-sm text-muted">
          Only admins can change these settings. You can try other values and preview their impact; nothing is saved.
        </p>
      )}
      <div className="grid gap-5 md:grid-cols-3">
        <div className="flex flex-col gap-1.5">
          <label className="flex flex-col gap-1.5 text-sm font-medium">
            Service level
            <select value={draft.serviceLevel} onChange={(e) => edit({ serviceLevel: Number(e.target.value) })} className={selectClass}>
              {SERVICE_LEVELS.map((v) => (
                <option key={v} value={v}>
                  {pct(v)}
                </option>
              ))}
            </select>
          </label>
          <p className="text-xs text-muted">
            How often stock should cover demand while an order is on the way. Higher means more safety stock and fewer
            stock-outs, at the cost of more cash in stock.
          </p>
        </div>
        <div className="flex flex-col gap-1.5">
          <TextField
            label="Review period (days)"
            type="number"
            min={7}
            max={90}
            value={draft.reviewDays}
            onChange={(e) => edit({ reviewDays: e.target.value.replace(/^0+(?=\d)/, "") })}
          />
          <p className="text-xs text-muted">How many days each order should cover after it arrives, until the next one. Longer means bigger, less frequent orders.</p>
        </div>
        <div className="flex flex-col gap-1.5">
          <TextField
            label="Excess threshold (days of cover)"
            type="number"
            min={60}
            max={365}
            value={draft.excessDays}
            onChange={(e) => edit({ excessDays: e.target.value.replace(/^0+(?=\d)/, "") })}
          />
          <p className="text-xs text-muted">Stock beyond this many days of demand counts as excess (cash tied up) on Today.</p>
        </div>
      </div>

      {error && <p className="text-sm text-stockout">{error}</p>}

      {changed && !impact && (
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => preview()} disabled={pending}>
            {pending ? "Calculating…" : "Preview impact…"}
          </Button>
          <Button variant="secondary" onClick={() => edit(toDraft(saved))} disabled={pending}>
            Discard changes
          </Button>
        </div>
      )}

      {impact && (
        <div role="alertdialog" aria-label="Confirm new settings" className="flex flex-col gap-3 rounded-lg border border-excess bg-excess-soft p-4 text-sm">
          <p className="font-semibold">{canSave ? "Apply these settings for everyone?" : "What these settings would change"}</p>
          <table className="tabular w-full max-w-lg text-left">
            <thead className="text-xs text-muted">
              <tr>
                <th className="py-1 font-medium">On the current data</th>
                <th className="py-1 text-right font-medium">Now</th>
                <th className="py-1 text-right font-medium">With changes</th>
              </tr>
            </thead>
            <tbody>
              {ROWS.map(({ key, label, money }) => {
                const fmt = (v: number) => (money ? formatUsd(v, { compact: true }) : formatCount(v));
                const same = fmt(impact.before[key]) === fmt(impact.after[key]);
                return (
                  <tr key={key} className="border-t border-excess/20">
                    <td className="py-1.5">{label}</td>
                    <td className="py-1.5 text-right">{fmt(impact.before[key])}</td>
                    <td className={`py-1.5 text-right ${same ? "text-muted" : "font-semibold"}`}>{fmt(impact.after[key])}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="text-muted">
            {canSave
              ? "Today, Products, recommendations, Analytics and the agent will all use the new values. The change is recorded in the activity log."
              : "This is a preview only; nothing was changed. Ask an admin to apply these values if they make sense."}
          </p>
          <div className="flex flex-wrap gap-2">
            {canSave && (
              <Button onClick={save} disabled={pending}>
                {pending ? "Saving…" : "Confirm and save"}
              </Button>
            )}
            <Button variant="secondary" onClick={() => (canSave ? setImpact(null) : edit(toDraft(saved)))} disabled={pending}>
              {canSave ? "Cancel" : "Close preview"}
            </Button>
          </div>
        </div>
      )}

      {!isDefault && !impact && (
        <button
          type="button"
          className="w-fit text-sm font-medium text-steel hover:underline"
          onClick={() => {
            edit(toDraft(DEFAULTS));
            preview(DEFAULTS);
          }}
        >
          Restore original defaults (95%, 30 days, 120 days)
        </button>
      )}
    </form>
  );
}
