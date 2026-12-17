// The product photo slot. The sample data has no photos, so it shows the category icon (and, large, the product
// name) instead of inventing images. When products get a real image URL, it goes here and every screen follows.
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

function Glyph({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      {children}
    </svg>
  );
}

// One line icon per category of the sample catalog; anything else gets a generic box.
const ICONS: Record<string, ReactNode> = {
  "Home & Kitchen": (
    <>
      <path d="M5 10h14v5a5 5 0 0 1-5 5h-4a5 5 0 0 1-5-5z" />
      <path d="M19 12h1.5a1.5 1.5 0 0 1 0 3H19M9 3.5c0 1.5 1 1.5 1 3M13 3.5c0 1.5 1 1.5 1 3" />
    </>
  ),
  "Personal Care": (
    <>
      <path d="M9 8h6v11.5a1.5 1.5 0 0 1-1.5 1.5h-3A1.5 1.5 0 0 1 9 19.5z" />
      <path d="M10.5 8V5.5h3V8M13.5 5.5H16M12 12v4" />
    </>
  ),
  "Outdoor & Garden": (
    <>
      <path d="M12 21v-9M12 12c0-4 3-7 7-7 0 4-3 7-7 7zM12 15c0-3-2.5-5.5-6-5.5 0 3 2.5 5.5 6 5.5z" />
      <path d="M7 21h10" />
    </>
  ),
  "Gifts & Seasonal": (
    <>
      <rect x="4" y="9" width="16" height="11" rx="1.5" />
      <path d="M3.5 9h17M12 9v11M12 9c-1.5-3-5-4-5-1.5S10 9 12 9zM12 9c1.5-3 5-4 5-1.5S14 9 12 9z" />
    </>
  ),
  Pet: (
    <>
      <circle cx="7" cy="10" r="1.6" />
      <circle cx="10.5" cy="6.5" r="1.6" />
      <circle cx="14.5" cy="6.5" r="1.6" />
      <circle cx="18" cy="10" r="1.6" />
      <path d="M12.5 11.5c2.5 0 5 3.5 5 5.5 0 1.8-1.5 2.5-3 2.5-1 0-1.5-.5-2-.5s-1 .5-2 .5c-1.5 0-3-.7-3-2.5 0-2 2.5-5.5 5-5.5z" />
    </>
  ),
};

const BOX = (
  <>
    <path d="M4 7.5 12 3.5l8 4v9l-8 4-8-4z" />
    <path d="M4 7.5l8 4 8-4M12 11.5v9" />
  </>
);

/** Small category icon next to the category name (lists). */
export function CategoryIcon({ category, className }: { category: string; className?: string }) {
  return <Glyph className={cn("size-4 shrink-0 text-steel", className)}>{ICONS[category] ?? BOX}</Glyph>;
}

/** The photo slot (detail and store): category icon, product name and category until there is a real photo. */
export function ProductImage({
  name,
  category,
  compact = false,
  className,
}: {
  name: string;
  category: string;
  /** Icon only, for cards that already show the name (store catalog). */
  compact?: boolean;
  className?: string;
}) {
  return (
    <div
      role="img"
      aria-label={`${name} (no photo yet)`}
      className={cn("flex aspect-square w-full flex-col items-center justify-center gap-3 rounded-xl bg-steel-soft p-6 text-center text-steel", className)}
    >
      <Glyph className={compact ? "size-12" : "size-16"}>{ICONS[category] ?? BOX}</Glyph>
      {!compact && (
        <>
          <span className="text-sm font-medium text-ink">{name}</span>
          <span className="font-mono text-[11px] tracking-[0.08em] text-muted uppercase">{category}</span>
        </>
      )}
    </div>
  );
}
