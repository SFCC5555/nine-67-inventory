"use client";
// Shows a timestamp (timestamptz) in the viewer's own time zone, so ops staff anywhere see their local time.
// The server doesn't know the viewer's zone: it renders UTC, and the browser swaps in local time after hydration.
import { useSyncExternalStore } from "react";

const noopSubscribe = () => () => {};

export function LocalTime({ iso, withTime = true }: { iso: string; withTime?: boolean }) {
  // false on the server and during hydration, true afterwards: avoids a hydration mismatch.
  const isClient = useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );

  const date = new Date(iso);
  const options: Intl.DateTimeFormatOptions = {
    month: "short",
    day: "numeric",
    year: "numeric",
    ...(withTime && { hour: "numeric", minute: "2-digit" }),
    ...(isClient ? {} : { timeZone: "UTC", timeZoneName: "short" }),
  };

  return (
    <time dateTime={iso} title={isClient ? undefined : "Shown in UTC until the page loads"}>
      {date.toLocaleString("en-US", options)}
    </time>
  );
}
