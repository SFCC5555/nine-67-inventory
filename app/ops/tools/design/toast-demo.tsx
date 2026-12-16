"use client";
// Buttons that fire each toast tone, for the design page.
import { Button } from "@/components/ui/button";
import { ToastCard, useToast } from "@/components/ui/toast";

export function ToastDemo() {
  const toast = useToast();
  return (
    <div className="flex flex-col gap-4">
      {/* Static previews; role is decorative here so screen readers don't announce them. */}
      <div aria-hidden="true" className="flex flex-wrap gap-3">
        <ToastCard tone="success" message="Marked as handled" />
        <ToastCard tone="error" message="Couldn't save. Try again." />
        <ToastCard tone="info" message="Import started" />
      </div>
      <p className="text-sm text-muted">Try them live:</p>
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" onClick={() => toast("Marked as handled")}>
          Success toast
        </Button>
        <Button variant="secondary" onClick={() => toast("Couldn't save. Try again.", "error")}>
          Error toast
        </Button>
        <Button variant="secondary" onClick={() => toast("Import started", "info")}>
          Info toast
        </Button>
      </div>
    </div>
  );
}
