// Date helpers on ISO strings ("YYYY-MM-DD"), always in UTC to avoid time-zone shifts.

const toDate = (iso: string) => new Date(`${iso}T00:00:00Z`);

export function addDays(iso: string, days: number): string {
  const d = toDate(iso);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** `count` consecutive days ending on `lastDay` (inclusive), oldest first. */
export function daysEndingOn(lastDay: string, count: number): string[] {
  return Array.from({ length: count }, (_, i) => addDays(lastDay, i - (count - 1)));
}

/** 0 = Sunday ... 6 = Saturday. */
export const weekday = (iso: string) => toDate(iso).getUTCDay();

/** 0 = January ... 11 = December. */
export const monthIndex = (iso: string) => toDate(iso).getUTCMonth();

export const dayOfMonth = (iso: string) => toDate(iso).getUTCDate();

export function daysInMonth(iso: string): number {
  const d = toDate(iso);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
}

/** Whole days from `from` to `to` (positive if `to` is later). */
export function daysBetween(from: string, to: string): number {
  return Math.round((toDate(to).getTime() - toDate(from).getTime()) / 86_400_000);
}
