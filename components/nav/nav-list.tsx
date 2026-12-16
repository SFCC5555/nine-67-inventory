// Main navigation, drawn two ways: a sidebar list (desktop) and a bottom tab bar (phones).
// Active = black (where you are); hover = steel (you can click). Pure markup: the active item is passed in,
// so it can render on the server (no active state) or from ActiveNav on the client (reads the URL).
import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { AnalyticsIcon, ProductsIcon, SuppliersIcon, TodayIcon, ToolsIcon } from "./nav-icons";

export type NavItem = { href: string; label: string; short: string; icon: ReactNode };

export const NAV_ITEMS: NavItem[] = [
  { href: "/ops", label: "Today", short: "Today", icon: <TodayIcon /> },
  { href: "/ops/products", label: "Products", short: "Products", icon: <ProductsIcon /> },
  { href: "/ops/suppliers", label: "Suppliers", short: "Suppliers", icon: <SuppliersIcon /> },
  { href: "/ops/analytics", label: "Analytics", short: "Analytics", icon: <AnalyticsIcon /> },
  { href: "/ops/tools", label: "Tools", short: "Tools", icon: <ToolsIcon /> },
];

/** Today matches only /ops; the others also match their sub-pages (/ops/products/GS-014). */
export function activeHrefFor(pathname: string | null): string | null {
  if (!pathname) return null;
  if (pathname === "/ops") return "/ops";
  const match = NAV_ITEMS.find((item) => item.href !== "/ops" && pathname.startsWith(item.href));
  return match?.href ?? null;
}

export function NavList({ variant, activeHref }: { variant: "sidebar" | "tabbar"; activeHref: string | null }) {
  if (variant === "sidebar") {
    return (
      <ul className="flex flex-col gap-1">
        {NAV_ITEMS.map((item) => {
          const active = item.href === activeHref;
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex min-h-11 items-center gap-3 rounded-lg border px-3 text-sm font-medium transition-colors",
                  active
                    ? "border-ink bg-ink text-white"
                    : "border-transparent text-ink hover:border-steel hover:text-steel",
                )}
              >
                {item.icon}
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    );
  }

  return (
    <ul className="grid grid-cols-5">
      {NAV_ITEMS.map((item) => {
        const active = item.href === activeHref;
        return (
          <li key={item.href}>
            <Link
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex min-h-16 flex-col items-center justify-center gap-1 text-[11px] font-medium",
                active ? "font-semibold text-ink" : "text-muted hover:text-steel",
              )}
            >
              {/* Active marker on top of the tab, so it isn't shown by color alone */}
              <span aria-hidden="true" className={cn("h-0.5 w-8 rounded-full", active ? "bg-ink" : "bg-transparent")} />
              {item.icon}
              {item.short}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
