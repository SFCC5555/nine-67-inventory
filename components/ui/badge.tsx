// Reason badge: the one-word "why" of an alert. White with a colored border and text; never color alone.
import { cn } from "@/lib/cn";

export type Tone = "stockout" | "excess" | "late" | "ok" | "neutral";

const tones: Record<Tone, string> = {
  stockout: "border-stockout text-stockout",
  excess: "border-excess text-excess",
  late: "border-late text-late",
  ok: "border-ok text-ok",
  neutral: "border-line text-muted",
};

const labels: Record<Tone, string> = {
  stockout: "Stock-out",
  excess: "Excess",
  late: "Late PO",
  ok: "Healthy",
  neutral: "Info",
};

export function Badge({ tone, children, className }: { tone: Tone; children?: React.ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border bg-surface px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap",
        tones[tone],
        className,
      )}
    >
      <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
      {children ?? labels[tone]}
    </span>
  );
}
