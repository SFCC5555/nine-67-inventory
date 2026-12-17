// Shared labels for supplier reliability (list and detail).
import type { Tone } from "@/components/ui/badge";
import { formatPercent } from "@/lib/format";

/** On-time rate tone: under 60% red, under 85% purple (late), otherwise green. */
export function onTimeTone(rate: number | null): Tone {
  if (rate === null) return "neutral";
  return rate < 0.6 ? "stockout" : rate < 0.85 ? "late" : "ok";
}

export const onTimeText = (rate: number | null) => (rate === null ? "No history" : `${formatPercent(rate)} on time`);

/** "+14 d" slower than quoted, "−2 d" faster, "as quoted". */
export function gapText(gap: number | null) {
  if (gap === null) return "—";
  const d = Math.round(gap);
  return d === 0 ? "as quoted" : d > 0 ? `+${d} d` : `−${-d} d`;
}
