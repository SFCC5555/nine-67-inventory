"use client";
// Reads the URL to highlight the current section. Rendered inside <Suspense> in the ops layout: with Cache
// Components, usePathname suspends on routes with unknown dynamic params (e.g. /ops/products/[sku]).
import { usePathname } from "next/navigation";
import { activeHrefFor, NavList } from "./nav-list";

export function ActiveNav({ variant }: { variant: "sidebar" | "tabbar" }) {
  return <NavList variant={variant} activeHref={activeHrefFor(usePathname())} />;
}
