"use client";
// Recomputes the stored Analytics value from the current data (takes a few seconds).
import { useTransition } from "react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { recalculateValue } from "./actions";

export function RecalculateButton() {
  const toast = useToast();
  const [pending, startTransition] = useTransition();
  return (
    <Button
      variant="secondary"
      size="sm"
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          const result = await recalculateValue();
          toast(result.ok ? result.message : result.error, result.ok ? "success" : "error");
        })
      }
    >
      {pending ? "Recalculating…" : "Recalculate"}
    </Button>
  );
}
