"use client";
// Toasts: short confirmations after an action ("Marked as handled"). Announced to screen readers via aria-live.
import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";

type ToastTone = "success" | "error" | "info";
type ToastItem = { id: number; message: string; tone: ToastTone };

const ToastContext = createContext<((message: string, tone?: ToastTone) => void) | null>(null);

const AUTO_DISMISS_MS = 4000;

const toneClasses: Record<ToastTone, string> = {
  success: "border-ok",
  error: "border-stockout",
  info: "border-steel",
};

const dotClasses: Record<ToastTone, string> = {
  success: "bg-ok",
  error: "bg-stockout",
  info: "bg-steel",
};

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const show = useCallback((message: string, tone: ToastTone = "success") => {
    const id = Date.now() + Math.random();
    setToasts((current) => [...current, { id, message, tone }]);
    setTimeout(() => setToasts((current) => current.filter((t) => t.id !== id)), AUTO_DISMISS_MS);
  }, []);

  return (
    <ToastContext value={show}>
      {children}
      {/* Phones: top center, just below the sticky top bar. Desktop: top right, clear of the Ask button. */}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-4 top-[calc(4rem+env(safe-area-inset-top))] z-50 flex flex-col items-center gap-2 lg:inset-x-auto lg:top-6 lg:right-6 lg:items-end"
      >
        {toasts.map((t) => (
          <ToastCard key={t.id} tone={t.tone} message={t.message} className="pointer-events-auto shadow-lg" />
        ))}
      </div>
    </ToastContext>
  );
}

/** One toast's look; also used static on the design page. */
export function ToastCard({ tone, message, className }: { tone: ToastTone; message: string; className?: string }) {
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={cn(
        "flex items-center gap-2 rounded-lg border bg-surface px-4 py-3 text-sm font-medium",
        toneClasses[tone],
        className,
      )}
    >
      <span aria-hidden="true" className={cn("size-2 rounded-full", dotClasses[tone])} />
      {message}
    </div>
  );
}

export function useToast() {
  const show = useContext(ToastContext);
  if (!show) throw new Error("useToast must be used inside <ToastProvider>");
  return show;
}
