"use client";
// "Adjust stock" (both roles) and "Edit product" (admins) as panels that open in place: simpler than a modal and
// comfortable on a phone. The server re-validates everything.
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { adjustStock, editProduct, type ActionResult } from "./actions";

const REASONS: [string, string][] = [
  ["cycle_count", "Cycle count"],
  ["damaged", "Damaged"],
  ["returned", "Returned"],
  ["other", "Other"],
];

const selectClass =
  "ui-select min-h-11 rounded-lg border border-line bg-surface px-3 text-base font-normal text-ink hover:border-steel";

type Supplier = { code: string; name: string; isPrimary: boolean };

export function ProductActions({
  sku,
  onHand,
  unitPrice,
  isActive,
  suppliers,
  isAdmin,
}: {
  sku: string;
  onHand: number;
  unitPrice: number;
  isActive: boolean;
  suppliers: Supplier[];
  isAdmin: boolean;
}) {
  const [open, setOpen] = useState<"adjust" | "edit" | null>(null);
  const toggle = (panel: "adjust" | "edit") => setOpen((current) => (current === panel ? null : panel));

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        <Button variant={open === "adjust" ? "primary" : "secondary"} aria-expanded={open === "adjust"} onClick={() => toggle("adjust")}>
          Adjust stock
        </Button>
        {isAdmin && (
          <Button variant={open === "edit" ? "primary" : "secondary"} aria-expanded={open === "edit"} onClick={() => toggle("edit")}>
            Edit product
          </Button>
        )}
      </div>
      {open === "adjust" && <AdjustForm sku={sku} onHand={onHand} onDone={() => setOpen(null)} />}
      {open === "edit" && isAdmin && (
        <EditForm sku={sku} unitPrice={unitPrice} isActive={isActive} suppliers={suppliers} onDone={() => setOpen(null)} />
      )}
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

function AdjustForm({ sku, onHand, onDone }: { sku: string; onHand: number; onDone: () => void }) {
  const { pending, error, submit } = useSubmit(onDone);
  return (
    <form
      className="flex flex-col gap-4 rounded-xl border border-line bg-surface p-4"
      onSubmit={(e) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        submit(() =>
          adjustStock({
            sku,
            countedQty: String(form.get("countedQty")),
            reason: String(form.get("reason")) as "cycle_count",
            note: String(form.get("note") ?? ""),
          }),
        );
      }}
    >
      <p className="text-sm text-muted">
        Enter the quantity you counted; the system records the difference from {onHand.toLocaleString("en-US")}, the
        reason and who made the change.
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <TextField label="Counted quantity" name="countedQty" type="number" inputMode="numeric" min={0} step={1} required defaultValue={onHand} />
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          Reason
          <select name="reason" required defaultValue="" className={selectClass}>
            <option value="" disabled>
              Choose a reason
            </option>
            {REASONS.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <TextField label="Note (optional)" name="note" maxLength={500} placeholder="e.g. 3 boxes crushed in transit" />
      {error && (
        <p role="alert" className="text-sm text-stockout">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Save count"}
        </Button>
        <Button type="button" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

function EditForm({
  sku,
  unitPrice,
  isActive,
  suppliers,
  onDone,
}: {
  sku: string;
  unitPrice: number;
  isActive: boolean;
  suppliers: Supplier[];
  onDone: () => void;
}) {
  const { pending, error, submit } = useSubmit(onDone);
  const currentPrimary = suppliers.find((s) => s.isPrimary)?.code ?? "";
  return (
    <form
      className="flex flex-col gap-4 rounded-xl border border-line bg-surface p-4"
      onSubmit={(e) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        const primary = String(form.get("primary") ?? "");
        submit(() =>
          editProduct({
            sku,
            unitPrice: String(form.get("unitPrice")),
            isActive: form.get("isActive") === "on",
            primarySupplierCode: primary && primary !== currentPrimary ? primary : undefined,
          }),
        );
      }}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <TextField label="Selling price (USD)" name="unitPrice" type="number" inputMode="decimal" min={0} step="0.01" required defaultValue={unitPrice.toFixed(2)} />
        {suppliers.length > 0 && (
          <label className="flex flex-col gap-1.5 text-sm font-medium">
            Primary supplier
            <select name="primary" defaultValue={currentPrimary} className={selectClass}>
              {currentPrimary === "" && <option value="">No primary set</option>}
              {suppliers.map((s) => (
                <option key={s.code} value={s.code}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      <label className="flex min-h-11 items-center gap-3 text-sm font-medium">
        <input type="checkbox" name="isActive" defaultChecked={isActive} className="size-5 accent-steel" />
        Active (inactive products leave the priority list and recommendations)
      </label>
      {error && (
        <p role="alert" className="text-sm text-stockout">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Save changes"}
        </Button>
        <Button type="button" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
