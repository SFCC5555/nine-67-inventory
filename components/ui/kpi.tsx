// KPI tile: eyebrow label, a big tabular number and an optional one-line hint.
import { cn } from "@/lib/cn";
import type { Tone } from "./badge";
import { Eyebrow } from "./eyebrow";

const valueTone: Record<Tone, string> = {
  stockout: "text-stockout",
  excess: "text-excess",
  late: "text-late",
  ok: "text-ok",
  neutral: "text-ink",
};

export function Kpi({
  label,
  value,
  hint,
  tone = "neutral",
  className,
}: {
  label: string;
  value: string;
  hint?: string;
  tone?: Tone;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col gap-1 rounded-xl border border-line bg-surface p-4", className)}>
      <Eyebrow>{label}</Eyebrow>
      <span className={cn("tabular text-2xl font-bold sm:text-3xl", valueTone[tone])}>{value}</span>
      {hint && <span className="text-sm text-muted">{hint}</span>}
    </div>
  );
}
