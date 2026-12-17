"use client";
// Admin panels that open in place: the supplier's quoted lead time, and one product's terms (cost, minimum
// order, case pack). The server validates again; RLS and the audit log back it up.
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { updateLeadTime, updateTerms, type ActionResult } from "./actions";

type Term = { sku: string; name: string; unitCost: number; moq: number; casePack: number };

const selectClass =
  "ui-select min-h-11 rounded-lg border border-line bg-surface px-3 text-base font-normal text-ink hover:border-steel";

export function SupplierEdits({ code, quotedLeadTimeDays, terms }: { code: string; quotedLeadTimeDays: number; terms: Term[] }) {
  const [open, setOpen] = useState<"lead" | "terms" | null>(null);
  const toggle = (panel: "lead" | "terms") => setOpen((current) => (current === panel ? null : panel));
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        <Button variant={open === "lead" ? "primary" : "secondary"} aria-expanded={open === "lead"} onClick={() => toggle("lead")}>
          Edit quoted lead time
        </Button>
        {terms.length > 0 && (
          <Button variant={open === "terms" ? "primary" : "secondary"} aria-expanded={open === "terms"} onClick={() => toggle("terms")}>
            Edit product terms
          </Button>
        )}
      </div>
      {open === "lead" && <LeadTimeForm code={code} current={quotedLeadTimeDays} onDone={() => setOpen(null)} />}
      {open === "terms" && <TermsForm code={code} terms={terms} onDone={() => setOpen(null)} />}
    </div>
  );
}

function useSubmit(onDone: () => void) {
  const toast = useToast();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const submit = (run: () => Promise<ActionResult>) =>
    startTransition(async () => {
      const result = await run();
      if (result.ok) {
        setError(null);
        toast(result.message, "success");
        onDone();
      } else {
        setError(result.error);
      }
    });
  return { pending, error, submit };
}

function LeadTimeForm({ code, current, onDone }: { code: string; current: number; onDone: () => void }) {
  const { pending, error, submit } = useSubmit(onDone);
  return (
    <form
      className="flex max-w-md flex-col gap-3 rounded-xl border border-line bg-surface p-4"
      onSubmit={(e) => {
        e.preventDefault();
        const days = Number(new FormData(e.currentTarget).get("days"));
        submit(() => updateLeadTime({ code, days }));
      }}
    >
      <TextField label="Quoted lead time (days)" name="days" type="number" min={1} max={365} required defaultValue={current} />
      <p className="text-xs text-muted">
        What the supplier promises. Recommendations use the real lead time once it has 3 or more received orders.
      </p>
      {error && <p className="text-sm text-stockout">{error}</p>}
      <div className="flex gap-2">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Save"}
        </Button>
        <Button variant="secondary" onClick={onDone} disabled={pending}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

function TermsForm({ code, terms, onDone }: { code: string; terms: Term[]; onDone: () => void }) {
  const { pending, error, submit } = useSubmit(onDone);
  const [sku, setSku] = useState(terms[0].sku);
  const t = terms.find((x) => x.sku === sku) ?? terms[0];
  return (
    <form
      className="flex max-w-xl flex-col gap-3 rounded-xl border border-line bg-surface p-4"
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        submit(() =>
          updateTerms({ code, sku, unitCost: Number(f.get("unitCost")), moq: Number(f.get("moq")), casePack: Number(f.get("casePack")) }),
        );
      }}
    >
      <label className="flex flex-col gap-1.5 text-sm font-medium">
        Product
        <select value={sku} onChange={(e) => setSku(e.target.value)} className={selectClass}>
          {terms.map((x) => (
            <option key={x.sku} value={x.sku}>
              {x.sku} · {x.name}
            </option>
          ))}
        </select>
      </label>
      {/* key: reset the fields to the chosen product's current terms */}
      <div key={sku} className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <TextField label="Unit cost ($)" name="unitCost" type="number" step="0.01" min={0} required defaultValue={t.unitCost} />
        <TextField label="Minimum order" name="moq" type="number" min={1} required defaultValue={t.moq} />
        <TextField label="Case pack" name="casePack" type="number" min={1} required defaultValue={t.casePack} />
      </div>
      <p className="text-xs text-muted">Changes the reorder quantity and cost for this product right away.</p>
      {error && <p className="text-sm text-stockout">{error}</p>}
      <div className="flex gap-2">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Save terms"}
        </Button>
        <Button variant="secondary" onClick={onDone} disabled={pending}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
