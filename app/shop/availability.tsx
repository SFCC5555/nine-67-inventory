// Availability line for shoppers: color plus words, never color alone.
import { cn } from "@/lib/cn";
import type { Availability } from "@/lib/data/shop";

export function AvailabilityText({ value, className }: { value: Availability; className?: string }) {
  const { text, tone } =
    value.band === "out"
      ? { text: "Out of stock", tone: "text-stockout" }
      : value.band === "low"
        ? { text: `Only ${value.left} left`, tone: "text-excess" }
        : { text: "In stock", tone: "text-ok" };
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-sm font-medium", tone, className)}>
      <span aria-hidden="true" className="size-2 rounded-full bg-current" />
      {text}
    </span>
  );
}
