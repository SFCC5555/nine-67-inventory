// Data table: thin steel header with white text, zebra-free rows, scrolls sideways on small screens.
// On phones, list screens may switch to cards instead; the table is for desktop-dense views.
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export function Table({ caption, children, className }: { caption?: string; children: ReactNode; className?: string }) {
  return (
    <div className={cn("overflow-x-auto rounded-xl border border-line bg-surface", className)}>
      <table className="w-full border-collapse text-sm">
        {caption && <caption className="sr-only">{caption}</caption>}
        {children}
      </table>
    </div>
  );
}

export function Th({ children, numeric = false }: { children: ReactNode; numeric?: boolean }) {
  return (
    <th
      scope="col"
      className={cn(
        "bg-steel px-4 py-2.5 text-xs font-semibold whitespace-nowrap text-white",
        numeric ? "text-right" : "text-left",
      )}
    >
      {children}
    </th>
  );
}

export function Td({ children, numeric = false }: { children: ReactNode; numeric?: boolean }) {
  return (
    <td className={cn("border-t border-line px-4 py-3 whitespace-nowrap", numeric && "tabular text-right")}>
      {children}
    </td>
  );
}
