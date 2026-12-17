// Tools hub: secondary screens (data imports, settings, design system).
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ActivityIcon, DataSourcesIcon, DesignSystemIcon, SettingsIcon, StoreIcon } from "@/components/nav/nav-icons";
import { PageHeader } from "@/components/ui/page-header";
import { RowsSkeleton } from "@/components/ui/skeleton";
import { requireUser } from "@/lib/auth";

export const metadata: Metadata = { title: "Tools" };

const TOOLS = [
  {
    href: "/ops/tools/data-sources",
    title: "Data sources",
    description: "Upload your Excel workbook: suppliers, products, stock, sales and purchase orders.",
    Icon: DataSourcesIcon,
  },
  { href: "/ops/tools/settings", title: "Settings", description: "Service level and planning defaults.", Icon: SettingsIcon },
  {
    href: "/ops/tools/activity",
    title: "Activity log",
    description: "Who changed what and when: settings, stock, alerts, catalog and imports.",
    Icon: ActivityIcon,
  },
  {
    href: "/shop",
    title: "Demo store",
    description: "9-shop, a stand-in for the client's web store: a demo order lowers stock and shows up here.",
    Icon: StoreIcon,
  },
  {
    href: "/ops/tools/design",
    title: "Design system",
    description: "Colors, type and components used in the app.",
    Icon: DesignSystemIcon,
  },
] as const;

export default function ToolsPage() {
  return (
    <Suspense fallback={<RowsSkeleton />}>
      <Content />
    </Suspense>
  );
}

async function Content() {
  // Both roles see every tool; admin-only actions (import, save settings) are disabled inside for ops leads.
  await requireUser();
  const tools = TOOLS;
  return (
    <div className="flex flex-col gap-8">
      <PageHeader eyebrow="Tools" title="Tools" description="Secondary screens for data, settings and design." />
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {tools.map((tool) => (
          <li key={tool.href}>
            <Link
              href={tool.href}
              className="group flex h-full items-start justify-between gap-4 rounded-xl border border-line bg-surface p-5 transition-colors hover:border-steel"
            >
              <span className="flex flex-col gap-1">
                <span className="font-semibold group-hover:text-steel">{tool.title}</span>
                <span className="text-sm text-muted">{tool.description}</span>
              </span>
              <span className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-canvas text-ink transition-colors group-hover:bg-steel group-hover:text-white">
                <tool.Icon />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
