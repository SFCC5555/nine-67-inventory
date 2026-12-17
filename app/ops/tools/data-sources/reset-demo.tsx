"use client";
// Admin-only "Reset demo": two steps, because it undoes everyone's changes (same pattern as saving settings).
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { useToast } from "@/components/ui/toast";
import { resetDemo } from "./actions";

export function ResetDemo() {
  const toast = useToast();
  const [confirming, setConfirming] = useState(false);
  const [pending, startTransition] = useTransition();

  const reset = () =>
    startTransition(async () => {
      const r = await resetDemo();
      toast(r.ok ? r.message : r.error, r.ok ? "success" : "error");
      setConfirming(false);
    });

  return (
    <section aria-labelledby="reset-title" className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-4 sm:p-5">
      <div className="flex flex-col gap-1">
        <h2 id="reset-title" className="font-semibold">
          Reset demo data
        </h2>
        <p className="text-sm text-muted">
          Puts the sample data back as it was: stock, prices, suppliers and their terms, sales, purchase orders and
          settings. Clears alert decisions, stock adjustments and store orders. The activity log is kept.
        </p>
      </div>
      {confirming ? (
        <div role="alertdialog" aria-label="Confirm reset" className="flex flex-col gap-3 rounded-lg border border-excess bg-excess-soft p-4 text-sm">
          <p className="font-semibold">Undo every change made in the demo, for everyone?</p>
          <p className="text-muted">It takes about a minute (the sales history is re-imported). Keep this page open.</p>
          <div className="flex flex-wrap gap-2">
            <Button variant="danger" onClick={reset} disabled={pending}>
              {pending ? (
                <>
                  <Spinner size="sm" label="Resetting" /> Resetting…
                </>
              ) : (
                "Reset now"
              )}
            </Button>
            <Button variant="secondary" onClick={() => setConfirming(false)} disabled={pending}>
              Cancel
            </Button>
          </div>
        </div>
      ) : (
        <Button variant="secondary" className="w-fit" onClick={() => setConfirming(true)}>
          Reset demo data…
        </Button>
      )}
    </section>
  );
}
