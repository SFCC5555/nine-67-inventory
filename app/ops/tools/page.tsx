// Tools hub: secondary screens (data imports, settings, design system).
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PageHeader } from "@/components/ui/page-header";
import { RowsSkeleton } from "@/components/ui/skeleton";
import { requireUser } from "@/lib/auth";

export const metadata: Metadata = { title: "Tools" };

const TOOLS = [
  {
    href: "/ops/tools/data-sources",
    title: "Data sources",
    description: "Upload your Excel workbook: suppliers, products, stock, sales and purchase orders.",
    adminOnly: true,
  },
  { href: "/ops/tools/settings", title: "Settings", description: "Service level and planning defaults.", adminOnly: true },
  {
    href: "/ops/tools/design",
    title: "Design system",
    description: "Colors, type and components used in the app.",
    adminOnly: false,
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
  const user = await requireUser();
  // Hide admin-only tools from ops leads (the pages also check the role on the server).
  const tools = TOOLS.filter((tool) => !tool.adminOnly || user.role === "admin");
  return (
    <div className="flex flex-col gap-8">
      <PageHeader eyebrow="Tools" title="Tools" description="Secondary screens for data, settings and design." />
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {tools.map((tool) => (
          <li key={tool.href}>
            <Link
              href={tool.href}
              className="flex h-full flex-col gap-1 rounded-xl border border-line bg-surface p-5 transition-colors hover:border-steel"
            >
              <span className="font-semibold">{tool.title} →</span>
              <span className="text-sm text-muted">{tool.description}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
