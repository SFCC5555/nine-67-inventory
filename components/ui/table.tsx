// Data table: thin steel header with white text, zebra-free rows, scrolls sideways on small screens.
// On phones, list screens may switch to cards instead; the table is for desktop-dense views.
// `fitScreen` caps the height to the viewport so the header can stick and the sideways scrollbar is always visible
// (scrolling inside it never spills over to the page);
// cells can stick to the left (`stickyLeft`, a left offset class) so the row stays identifiable while scrolling.
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export function Table({
  caption,
  children,
  className,
  fitScreen = false,
}: {
  caption?: string;
  children: ReactNode;
  className?: string;
  fitScreen?: boolean;
}) {
  return (
    <div
      className={cn(
        "rounded-xl border border-line bg-surface",
        fitScreen ? "table-scroll max-h-[calc(100dvh-10rem)] overflow-auto overscroll-contain" : "overflow-x-auto",
        className,
      )}
    >
      <table className="w-full border-separate border-spacing-0 text-sm">
        {caption && <caption className="sr-only">{caption}</caption>}
        {children}
      </table>
    </div>
  );
}

export function Th({
  children,
  numeric = false,
  className,
  stickyLeft,
}: {
  children: ReactNode;
  numeric?: boolean;
  className?: string;
  stickyLeft?: string;
}) {
  return (
    <th
      scope="col"
      className={cn(
        "sticky top-0 z-10 bg-steel px-4 py-2.5 text-xs font-semibold whitespace-nowrap text-white",
        numeric ? "text-right" : "text-left",
        stickyLeft && cn("z-20", stickyLeft),
        className,
      )}
    >
      {children}
    </th>
  );
}

export function Td({
  children,
  numeric = false,
  wrap = false,
  className,
  stickyLeft,
}: {
  children: ReactNode;
  numeric?: boolean;
  /** Let long text use two lines instead of widening the table. */
  wrap?: boolean;
  className?: string;
  stickyLeft?: string;
}) {
  return (
    <td
      className={cn(
        "border-t border-line px-4 py-3",
        wrap ? "min-w-48" : "whitespace-nowrap",
        numeric && "tabular text-right",
        // Sticky cells need their own background (and follow the row hover) so scrolled cells don't show through.
        stickyLeft && cn("sticky z-[1] bg-surface group-hover:bg-canvas", stickyLeft),
        className,
      )}
    >
      {children}
    </td>
  );
}
