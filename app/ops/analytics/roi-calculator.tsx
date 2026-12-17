"use client";
// ROI calculator: the yearly value with editable assumptions, recomputed as you type (same valueRoi the server
// uses). Anyone can try numbers; only admins save them as the default everyone sees.
import { useState, useTransition } from "react";
import { BrandCard } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { formatCount, formatUsd } from "@/lib/format";
import { valueRoi, type RoiAssumptions, type RoiBasis } from "@/lib/inventory/roi";
import { saveRoiAssumptions } from "./actions";

// Text while editing, so a half-typed number doesn't jump around.
type Draft = Record<keyof RoiAssumptions, string>;
const toDraft = (a: RoiAssumptions): Draft => ({
  carryingCostRate: String(Math.round(a.carryingCostRate * 1000) / 10),
  plannerHoursPerWeek: String(a.plannerHoursPerWeek),
  plannerHourlyCost: String(a.plannerHourlyCost),
  appCostPerYear: String(a.appCostPerYear),
});
const fromDraft = (d: Draft): RoiAssumptions => ({
  carryingCostRate: Number(d.carryingCostRate) / 100,
  plannerHoursPerWeek: Number(d.plannerHoursPerWeek),
  plannerHourlyCost: Number(d.plannerHourlyCost),
  appCostPerYear: Number(d.appCostPerYear),
});
const valid = (a: RoiAssumptions) =>
  Object.values(a).every((v) => Number.isFinite(v) && v >= 0) && a.carryingCostRate <= 1 && a.plannerHoursPerWeek <= 80;

const usd = (v: number) => formatUsd(v, { compact: true });
const times = (v: number | null) => (v === null ? "—" : `${v.toFixed(1)}×`);

// The defaults shipped with the app (same as the database defaults), to undo a bad save in one click.
const ORIGINAL: RoiAssumptions = { carryingCostRate: 0.25, plannerHoursPerWeek: 10, plannerHourlyCost: 45, appCostPerYear: 30_000 };

export function RoiCalculator({ basis, saved, isAdmin }: { basis: RoiBasis; saved: RoiAssumptions; isAdmin: boolean }) {
  const toast = useToast();
  const [draft, setDraft] = useState(() => toDraft(saved));
  const [pending, startTransition] = useTransition();
  // Saving changes what everyone sees, so it takes two steps: review before → after, then confirm.
  const [confirming, setConfirming] = useState(false);
  const current = fromDraft(draft);
  const ok = valid(current);
  const changed = JSON.stringify(draft) !== JSON.stringify(toDraft(saved));
  const r = valueRoi(basis, ok ? current : saved);
  const { headline } = r;

  const before = valueRoi(basis, saved).headline;
  const isOriginal = JSON.stringify(toDraft(saved)) === JSON.stringify(toDraft(ORIGINAL));

  const set = (key: keyof RoiAssumptions) => (e: React.ChangeEvent<HTMLInputElement>) => {
    setConfirming(false);
    setDraft((d) => ({ ...d, [key]: e.target.value }));
  };
  const save = () =>
    startTransition(async () => {
      const result = await saveRoiAssumptions(current);
      toast(result.ok ? result.message : result.error, result.ok ? "success" : "error");
      if (result.ok) setConfirming(false);
    });

  return (
    <BrandCard
      eyebrow="ROI calculator · what the app is worth a year"
      title={`${headline.roi === null ? "—" : `${headline.roi.toFixed(1)}×`} ROI · ${usd(headline.benefit)} a year`}
      size="lg"
    >
      <div className="grid gap-6 lg:grid-cols-[1fr_minmax(0,22rem)]">
        <div className="flex flex-col gap-4">
          <p className="text-sm text-muted">
            ROI = (value a year − app cost) ÷ app cost.{" "}
            <span className="font-semibold text-ink">{usd(headline.net)} net</span>
            {headline.paybackMonths !== null && <> · pays back in {headline.paybackMonths.toFixed(1)} months</>}.
          </p>

          <dl className="flex flex-col divide-y divide-line text-sm">
            <Row label="Margin protected" hint="Fewer lost sales than the spreadsheet process (next 90 days, × 365/90)" value={usd(r.marginProtectedPerYear)} />
            <Row
              label="Carrying cost avoided"
              hint={`${usd(r.stockReduced)} less stock on average × ${draft.carryingCostRate || 0}% a year`}
              value={usd(r.carryingCostAvoidedPerYear)}
            />
            <Row
              label="Planner time saved"
              hint={`${draft.plannerHoursPerWeek || 0} h a week × $${draft.plannerHourlyCost || 0} × 52`}
              value={usd(headline.hoursSavedPerYear)}
            />
            <Row label="App cost" hint="Per year" value={`−${usd(current.appCostPerYear || 0)}`} />
            <Row label="Net value" value={usd(headline.net)} strong />
          </dl>

          <p className="rounded-lg bg-canvas p-3 text-sm text-muted">
            <span className="font-medium text-ink">Upside: up to {usd(r.upside.benefit)} a year.</span> Last year the app
            would have warned early enough to prevent {usd(basis.backtest.summary.preventableMargin)} of lost margin. That
            is a ceiling if every warning is acted on, not a promise.
          </p>
        </div>

        <form className="flex flex-col gap-3" onSubmit={(e) => e.preventDefault()}>
          <p className="text-sm font-semibold">Assumptions</p>
          <TextField label="Carrying cost (% of stock value a year)" inputMode="decimal" value={draft.carryingCostRate} onChange={set("carryingCostRate")} />
          <div className="grid grid-cols-2 gap-3">
            <TextField label="Planner hours saved a week" inputMode="decimal" value={draft.plannerHoursPerWeek} onChange={set("plannerHoursPerWeek")} />
            <TextField label="Planner cost per hour ($)" inputMode="decimal" value={draft.plannerHourlyCost} onChange={set("plannerHourlyCost")} />
          </div>
          <TextField label="App cost a year ($)" inputMode="decimal" value={draft.appCostPerYear} onChange={set("appCostPerYear")} />
          {!ok && <p className="text-sm text-stockout">Use numbers ≥ 0 (carrying cost up to 100%, up to 80 hours).</p>}
          <p className="text-xs text-muted">
            {isAdmin
              ? "Saving changes the default for everyone. The carrying cost also prices excess stock on Today."
              : `Try your own numbers; only an admin can save them as the default. Saved: ${formatCount(saved.plannerHoursPerWeek)} h, ${usd(saved.appCostPerYear)} a year.`}
          </p>
          {changed && !confirming && (
            <div className="flex flex-wrap gap-2">
              {isAdmin && (
                <Button onClick={() => setConfirming(true)} disabled={!ok}>
                  Save as default…
                </Button>
              )}
              <Button variant="secondary" onClick={() => setDraft(toDraft(saved))}>
                Discard changes
              </Button>
            </div>
          )}
          {isAdmin && changed && confirming && (
            <div role="alertdialog" aria-label="Confirm new defaults" className="flex flex-col gap-3 rounded-lg border border-excess bg-excess-soft p-3 text-sm">
              <p className="font-semibold">Change the defaults for everyone?</p>
              <p className="tabular">
                ROI {times(before.roi)} → <span className="font-semibold">{times(headline.roi)}</span> · value a year{" "}
                {usd(before.benefit)} → <span className="font-semibold">{usd(headline.benefit)}</span>
              </p>
              <p className="text-muted">
                Today, Analytics and the agent will show the new ROI for every user, and the carrying cost also changes
                the excess-stock dollars on Today. The change is recorded in the audit log.
              </p>
              <div className="flex flex-wrap gap-2">
                <Button onClick={save} disabled={pending}>
                  {pending ? "Saving…" : "Confirm and save"}
                </Button>
                <Button variant="secondary" onClick={() => setConfirming(false)} disabled={pending}>
                  Cancel
                </Button>
              </div>
            </div>
          )}
          {isAdmin && !isOriginal && !confirming && (
            <button
              type="button"
              className="w-fit text-sm font-medium text-steel hover:underline"
              onClick={() => {
                setDraft(toDraft(ORIGINAL));
                setConfirming(true);
              }}
            >
              Restore original defaults (25%, 10 h, $45, $30K)
            </button>
          )}
        </form>
      </div>
    </BrandCard>
  );
}

function Row({ label, hint, value, strong = false }: { label: string; hint?: string; value: string; strong?: boolean }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2.5">
      <div className="flex flex-col">
        <dt className={strong ? "font-semibold" : "font-medium"}>{label}</dt>
        {hint && <span className="text-xs text-muted">{hint}</span>}
      </div>
      <dd className={`tabular shrink-0 ${strong ? "text-base font-bold" : "font-semibold"}`}>{value}</dd>
    </div>
  );
}
