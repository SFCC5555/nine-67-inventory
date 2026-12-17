// Data sources: everyone sees where the data comes from and the import history; only admins upload (the
// server action checks the role again, and RLS only lets admins write).
import type { Metadata } from "next";
import { Suspense } from "react";
import { LocalTime } from "@/components/local-time";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { RowsSkeleton } from "@/components/ui/skeleton";
import { Table, Td, Th } from "@/components/ui/table";
import { requireUser } from "@/lib/auth";
import { DATASET_INFO } from "@/lib/import/catalog";
import type { Dataset } from "@/lib/import/datasets";
import { formatCount } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { ImportPanel } from "./import-panel";
import { ResetDemo } from "./reset-demo";

export const metadata: Metadata = { title: "Data sources" };

export default function DataSourcesPage() {
  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        back={{ href: "/ops/tools", label: "Tools" }}
        eyebrow="Tools"
        title="Data sources"
        description="Bring in the spreadsheets you already keep. Every row is checked first: problems are listed with their row number and skipped. Uploading the same file again changes nothing."
      />
      <Suspense fallback={<RowsSkeleton rows={6} />}>
        <Content />
      </Suspense>
    </div>
  );
}

async function Content() {
  const user = await requireUser();
  return (
    <>
      <ImportPanel canImport={user.role === "admin"} />
      <section aria-labelledby="history-title" className="flex flex-col gap-3">
        <h2 id="history-title" className="text-lg font-semibold">
          Import history
        </h2>
        <History />
      </section>
      {user.role === "admin" && <ResetDemo />}
    </>
  );
}

async function History() {
  const supabase = await createClient();
  const [{ data: batches, error }, { data: profiles }] = await Promise.all([
    supabase
      .from("import_batches")
      .select("id, dataset, file_name, rows_ok, rows_failed, user_id, created_at")
      .order("created_at", { ascending: false })
      .limit(20),
    supabase.from("profiles").select("user_id, full_name"),
  ]);
  if (error) throw new Error(`Could not load the import history: ${error.message}`);
  if (!batches || batches.length === 0) {
    return <EmptyState title="No imports yet" description="Upload the workbook above; the tabs are imported in the right order." />;
  }

  const names = new Map((profiles ?? []).map((p) => [p.user_id as string, p.full_name as string]));
  return (
    <Table caption="Last 20 imports">
      <thead>
        <tr>
          <Th>When</Th>
          <Th>File</Th>
          <Th>Data</Th>
          <Th numeric>Saved</Th>
          <Th numeric>Skipped</Th>
          <Th>By</Th>
        </tr>
      </thead>
      <tbody>
        {batches.map((b) => (
          <tr key={b.id}>
            <Td>
              <LocalTime iso={b.created_at} />
            </Td>
            <Td>{b.file_name}</Td>
            <Td>{DATASET_INFO[b.dataset as Dataset]?.title ?? b.dataset}</Td>
            <Td numeric>{formatCount(b.rows_ok)}</Td>
            <Td numeric>{b.rows_failed > 0 ? <Badge tone="excess">{formatCount(b.rows_failed)}</Badge> : "0"}</Td>
            <Td>{names.get(b.user_id) ?? "—"}</Td>
          </tr>
        ))}
      </tbody>
    </Table>
  );
}
