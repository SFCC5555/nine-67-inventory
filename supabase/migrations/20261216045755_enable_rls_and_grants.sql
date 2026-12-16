-- Security model:
--   anon          → nothing (the public store goes through server code with service_role).
--   authenticated → only users with a profile; ops_lead reads everything and handles alerts,
--                   admin also edits catalog/settings and imports data. Enforced by RLS policies.
--   service_role  → server only (secret key); bypasses RLS.
-- Privileges are granted explicitly: "expose new tables automatically" is off on this project.

-- ── Clean slate ──────────────────────────────────────────────────────────────

-- New tables still carry TRUNCATE/REFERENCES/TRIGGER/MAINTAIN for API roles; they are never needed.
revoke all on all tables in schema public from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on tables from anon, authenticated;

-- Postgres lets PUBLIC execute every new function; each function gets explicit grants below.
revoke execute on all functions in schema public from public, anon, authenticated;

-- RLS is already on (auto-enabled), stated explicitly so the schema doesn't depend on a project setting.
alter table public.profiles             enable row level security;
alter table public.suppliers            enable row level security;
alter table public.products             enable row level security;
alter table public.supplier_products    enable row level security;
alter table public.inventory            enable row level security;
alter table public.sales_daily          enable row level security;
alter table public.stock_adjustments    enable row level security;
alter table public.purchase_orders      enable row level security;
alter table public.purchase_order_lines enable row level security;
alter table public.settings             enable row level security;
alter table public.alert_actions        enable row level security;
alter table public.store_orders         enable row level security;
alter table public.store_order_lines    enable row level security;
alter table public.import_batches       enable row level security;
alter table public.audit_log            enable row level security;


-- ── Role helper ──────────────────────────────────────────────────────────────

-- Role of the signed-in user ('ops_lead' | 'admin'), or null without a profile.
-- security definer: policies call it without needing access to every profile row.
create function public.app_role()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select role from public.profiles where user_id = auth.uid();
$$;
revoke execute on function public.app_role() from public, anon;
grant execute on function public.app_role() to authenticated, service_role;


-- ── Server role ──────────────────────────────────────────────────────────────

grant select, insert, update, delete on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;
grant execute on function public.place_store_order(uuid, jsonb) to service_role;
grant execute on function public.adjust_stock(bigint, integer, text, text) to authenticated, service_role;


-- ── Read access (any user with a profile) ────────────────────────────────────

grant select on
  public.profiles, public.suppliers, public.products, public.supplier_products, public.inventory,
  public.sales_daily, public.stock_adjustments, public.purchase_orders, public.purchase_order_lines,
  public.settings, public.alert_actions, public.store_orders, public.store_order_lines,
  public.import_batches, public.audit_log,
  public.v_supplier_performance, public.v_inbound
to authenticated;

create policy "profile users read" on public.profiles             for select to authenticated using ((select public.app_role()) is not null);
create policy "profile users read" on public.suppliers            for select to authenticated using ((select public.app_role()) is not null);
create policy "profile users read" on public.products             for select to authenticated using ((select public.app_role()) is not null);
create policy "profile users read" on public.supplier_products    for select to authenticated using ((select public.app_role()) is not null);
create policy "profile users read" on public.inventory            for select to authenticated using ((select public.app_role()) is not null);
create policy "profile users read" on public.sales_daily          for select to authenticated using ((select public.app_role()) is not null);
create policy "profile users read" on public.stock_adjustments    for select to authenticated using ((select public.app_role()) is not null);
create policy "profile users read" on public.purchase_orders      for select to authenticated using ((select public.app_role()) is not null);
create policy "profile users read" on public.purchase_order_lines for select to authenticated using ((select public.app_role()) is not null);
create policy "profile users read" on public.settings             for select to authenticated using ((select public.app_role()) is not null);
create policy "profile users read" on public.alert_actions        for select to authenticated using ((select public.app_role()) is not null);
create policy "profile users read" on public.store_orders         for select to authenticated using ((select public.app_role()) is not null);
create policy "profile users read" on public.store_order_lines    for select to authenticated using ((select public.app_role()) is not null);
create policy "profile users read" on public.import_batches       for select to authenticated using ((select public.app_role()) is not null);
create policy "profile users read" on public.audit_log            for select to authenticated using ((select public.app_role()) is not null);


-- ── Admin writes: catalog, stock snapshots, history (imports and edits) ──────
-- No DELETE: imports upsert, and nothing in the app removes records.

grant insert, update on
  public.suppliers, public.products, public.supplier_products, public.inventory,
  public.sales_daily, public.purchase_orders, public.purchase_order_lines
to authenticated;

create policy "admin insert" on public.suppliers            for insert to authenticated with check ((select public.app_role()) = 'admin');
create policy "admin update" on public.suppliers            for update to authenticated using ((select public.app_role()) = 'admin') with check ((select public.app_role()) = 'admin');
create policy "admin insert" on public.products             for insert to authenticated with check ((select public.app_role()) = 'admin');
create policy "admin update" on public.products             for update to authenticated using ((select public.app_role()) = 'admin') with check ((select public.app_role()) = 'admin');
create policy "admin insert" on public.supplier_products    for insert to authenticated with check ((select public.app_role()) = 'admin');
create policy "admin update" on public.supplier_products    for update to authenticated using ((select public.app_role()) = 'admin') with check ((select public.app_role()) = 'admin');
create policy "admin insert" on public.inventory            for insert to authenticated with check ((select public.app_role()) = 'admin');
create policy "admin update" on public.inventory            for update to authenticated using ((select public.app_role()) = 'admin') with check ((select public.app_role()) = 'admin');
create policy "admin insert" on public.sales_daily          for insert to authenticated with check ((select public.app_role()) = 'admin');
create policy "admin update" on public.sales_daily          for update to authenticated using ((select public.app_role()) = 'admin') with check ((select public.app_role()) = 'admin');
create policy "admin insert" on public.purchase_orders      for insert to authenticated with check ((select public.app_role()) = 'admin');
create policy "admin update" on public.purchase_orders      for update to authenticated using ((select public.app_role()) = 'admin') with check ((select public.app_role()) = 'admin');
create policy "admin insert" on public.purchase_order_lines for insert to authenticated with check ((select public.app_role()) = 'admin');
create policy "admin update" on public.purchase_order_lines for update to authenticated using ((select public.app_role()) = 'admin') with check ((select public.app_role()) = 'admin');

-- Settings: admin edits thresholds and ROI assumptions (not the row id).
grant update (business_date, service_level, review_period_days, excess_cover_days, carrying_cost_rate,
              planner_hours_per_week, planner_hourly_cost, app_cost_per_year, updated_by)
  on public.settings to authenticated;
create policy "admin update" on public.settings for update to authenticated
  using ((select public.app_role()) = 'admin')
  with check ((select public.app_role()) = 'admin' and updated_by = (select auth.uid()));

-- Import history: the admin records their own batches.
grant insert, update (rows_ok, rows_failed, errors) on public.import_batches to authenticated;
create policy "admin insert own" on public.import_batches for insert to authenticated
  with check ((select public.app_role()) = 'admin' and user_id = (select auth.uid()));
create policy "admin update own" on public.import_batches for update to authenticated
  using ((select public.app_role()) = 'admin' and user_id = (select auth.uid()))
  with check ((select public.app_role()) = 'admin' and user_id = (select auth.uid()));


-- ── Ops writes: alert decisions (both roles, signed as themselves) ───────────

grant insert, update, delete on public.alert_actions to authenticated;
create policy "profile users insert own" on public.alert_actions for insert to authenticated
  with check ((select public.app_role()) is not null and user_id = (select auth.uid()));
create policy "profile users update own" on public.alert_actions for update to authenticated
  using ((select public.app_role()) is not null)
  with check ((select public.app_role()) is not null and user_id = (select auth.uid()));
create policy "profile users delete" on public.alert_actions for delete to authenticated
  using ((select public.app_role()) is not null);

-- Not granted on purpose: stock_adjustments (only via adjust_stock), store_* (only via place_store_order),
-- audit_log (only via triggers and functions), profiles writes (managed by the server).


-- ── Audit trail (written by the database, so no code path can skip it) ───────

create function public.write_audit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row jsonb := to_jsonb(coalesce(new, old));
begin
  insert into public.audit_log (user_id, action, entity, entity_id, details)
  values (
    auth.uid(),
    lower(tg_op),
    tg_table_name,
    coalesce(v_row ->> 'id', v_row ->> 'product_id'),
    jsonb_build_object(
      'before', case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end,
      'after',  case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end
    )
  );
  return coalesce(new, old);
end;
$$;
revoke execute on function public.write_audit() from public, anon, authenticated;

-- updated_at must only move on a real change; otherwise every upsert would look like an edit to the audit.
-- (Recreated here because the original triggers are in an already-applied migration.)
drop trigger suppliers_updated_at on public.suppliers;
drop trigger products_updated_at on public.products;
drop trigger supplier_products_updated_at on public.supplier_products;
drop trigger inventory_updated_at on public.inventory;
drop trigger settings_updated_at on public.settings;
create trigger suppliers_updated_at before update on public.suppliers
  for each row when (old is distinct from new) execute function public.set_updated_at();
create trigger products_updated_at before update on public.products
  for each row when (old is distinct from new) execute function public.set_updated_at();
create trigger supplier_products_updated_at before update on public.supplier_products
  for each row when (old is distinct from new) execute function public.set_updated_at();
create trigger inventory_updated_at before update on public.inventory
  for each row when (old is distinct from new) execute function public.set_updated_at();
create trigger settings_updated_at before update on public.settings
  for each row when (old is distinct from new) execute function public.set_updated_at();

-- Edits are logged only when something actually changed (re-importing the same file logs nothing).
create trigger audit_products after update on public.products
  for each row when (old is distinct from new) execute function public.write_audit();
create trigger audit_suppliers after update on public.suppliers
  for each row when (old is distinct from new) execute function public.write_audit();
create trigger audit_supplier_products after update on public.supplier_products
  for each row when (old is distinct from new) execute function public.write_audit();
create trigger audit_settings after update on public.settings
  for each row when (old is distinct from new) execute function public.write_audit();
create trigger audit_alert_actions after insert or update or delete on public.alert_actions
  for each row execute function public.write_audit();
create trigger audit_import_batches after insert on public.import_batches
  for each row execute function public.write_audit();
