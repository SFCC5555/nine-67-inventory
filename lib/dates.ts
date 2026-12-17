// Business days are plain "YYYY-MM-DD" strings, computed in UTC. Never turn one into a local Date: in Ecuador
// (UTC-5) "2026-12-15" at midnight UTC is still Dec 14 locally, the classic off-by-one-day bug.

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

/** Day for display, e.g. "Dec 15, 2026" or "Dec 15" without the year. Formatted in UTC, so it never shifts a day. */
export function formatDay(iso: string, options: { year?: boolean } = {}): string {
  return toDate(iso).toLocaleDateString("en-US", {
    timeZone: "UTC",
    month: "short",
    day: "numeric",
    ...(options.year === false ? {} : { year: "numeric" }),
  });
}

/** "Feb 17" for dates within about six months of `from`; "Nov 13, 2027" further out, so it can't read as past. */
export function formatAhead(iso: string, from: string): string {
  return formatDay(iso, { year: Math.abs(daysBetween(from, iso)) > 182 });
}
