"use client";
// Done / Snooze / Undo buttons for one alert on Today.
import { useTransition } from "react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { decideAlert } from "./actions";

type Reason = "stockout" | "excess" | "late_po";

export function AlertActions({ sku, reason, hidden }: { sku: string; reason: Reason; hidden: boolean }) {
  const toast = useToast();
  const [pending, startTransition] = useTransition();

  function decide(decision: "handled" | "snoozed" | "reopen", message: string) {
    startTransition(async () => {
      const result = await decideAlert({ sku, reason, decision });
      toast(result.ok ? message : (result.error ?? "Could not save."), result.ok ? "success" : "error");
    });
  }

  if (hidden) {
    return (
      <Button size="sm" variant="ghost" disabled={pending} onClick={() => decide("reopen", `${sku} is back on the list`)}>
        Undo
      </Button>
    );
  }
  return (
    <div className="flex gap-2">
      <Button size="sm" variant="secondary" disabled={pending} onClick={() => decide("handled", `${sku} marked as done`)}>
        Done
      </Button>
      <Button size="sm" variant="ghost" disabled={pending} onClick={() => decide("snoozed", `${sku} snoozed for 7 days`)}>
        Snooze 7 days
      </Button>
    </div>
  );
}
