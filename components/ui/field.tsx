// Labeled text input. Label above (never placeholder-only), 44px tall, steel border on focus.
import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

export function TextField({ label, className, ...props }: ComponentProps<"input"> & { label: string }) {
  return (
    <label className={cn("flex flex-col gap-1.5 text-sm font-medium", className)}>
      {label}
      <input
        className="min-h-11 rounded-lg border border-line bg-surface px-3 text-base font-normal text-ink transition-colors placeholder:text-muted hover:border-steel focus:border-steel"
        {...props}
      />
    </label>
  );
}
