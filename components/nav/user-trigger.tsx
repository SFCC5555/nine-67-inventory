"use client";
// Focusable user name/avatar. On phones (autoHideMs) the card it opens closes by itself after a moment.
import { useEffect, useRef, type ReactNode } from "react";

export function UserTrigger({ autoHideMs, className, children }: { autoHideMs?: number; className?: string; children: ReactNode }) {
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  return (
    <div
      tabIndex={0}
      className={className}
      onFocus={(e) => {
        if (!autoHideMs) return;
        const el = e.currentTarget;
        window.clearTimeout(timer.current);
        timer.current = window.setTimeout(() => el.blur(), autoHideMs);
      }}
      onBlur={() => window.clearTimeout(timer.current)}
    >
      {children}
    </div>
  );
}
