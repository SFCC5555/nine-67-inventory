-- Step 10: the Analytics result (12-month backtest + 90-day projection) takes seconds to compute, so it is stored.
-- One row. Any staff member's visit computes it when missing; an import deletes it so the next visit recomputes.
-- ROI itself is not stored: it is recomputed on every view from this result and the assumptions in settings.
create table public.value_snapshots (
  id smallint primary key default 1 check (id = 1),
  business_date date not null,
  result jsonb not null,
  computed_at timestamptz not null default now(),
  computed_by uuid references auth.users (id) on delete set null
);

alter table public.value_snapshots enable row level security;
grant select, insert, update, delete on public.value_snapshots to authenticated;
grant all on public.value_snapshots to service_role;

create policy "staff read" on public.value_snapshots for select to authenticated
  using ((select public.app_role()) is not null);
create policy "staff insert" on public.value_snapshots for insert to authenticated
  with check ((select public.app_role()) is not null and computed_by = (select auth.uid()));
create policy "staff update" on public.value_snapshots for update to authenticated
  using ((select public.app_role()) is not null)
  with check ((select public.app_role()) is not null and computed_by = (select auth.uid()));
-- Deleting only marks it stale (it is recomputed on the next visit); imports and recalculation use it.
create policy "staff delete" on public.value_snapshots for delete to authenticated
  using ((select public.app_role()) is not null);
