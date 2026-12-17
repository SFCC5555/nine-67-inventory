// Surface for grouped content. Optional header with an eyebrow label, a title and a right-side action.
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { Eyebrow } from "./eyebrow";

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cn("rounded-xl border border-line bg-surface p-4 sm:p-5", className)}>{children}</div>;
}

export function CardHeader({ eyebrow, title, action }: { eyebrow?: string; title?: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-4 flex items-start justify-between gap-3">
      <div className="flex flex-col gap-1">
        {eyebrow && <Eyebrow>{eyebrow}</Eyebrow>}
        {title && <h2 className="text-lg font-semibold">{title}</h2>}
      </div>
      {action}
    </div>
  );
}

/**
 * Featured card: steel header band with white text. Use for one or two "business story" cards per screen
 * (yearly value, Analytics cards), never for the daily work lists, where alert colors must lead.
 */
export function BrandCard({
  eyebrow,
  title,
  action,
  className,
  size = "md",
  children,
}: {
  eyebrow?: string;
  title: ReactNode;
  /** "lg" for a headline figure as the title (e.g. the ROI). */
  size?: "md" | "lg";
  action?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cn("overflow-hidden rounded-xl border border-steel bg-surface", className)}>
      <div className="flex items-start justify-between gap-3 bg-steel px-4 py-3 text-white sm:px-5">
        <div className="flex flex-col gap-0.5">
          {eyebrow && (
            <span className="font-mono text-xs font-medium tracking-[0.12em] text-white/85 uppercase">{eyebrow}</span>
          )}
          <h2 className={cn("font-semibold", size === "lg" ? "tabular text-2xl sm:text-3xl" : "text-lg")}>{title}</h2>
        </div>
        {action}
      </div>
      <div className="p-4 sm:p-5">{children}</div>
    </div>
  );
}
