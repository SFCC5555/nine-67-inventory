-- Core tables for Inventory Intelligence.
-- Business rules that the database can guarantee (valid values, no negative stock, one primary supplier per
-- product) are enforced here with constraints, not only in application code.
-- RLS and grants live in a later migration.

-- ── Helpers ──────────────────────────────────────────────────────────────────

-- Keeps updated_at current on every UPDATE.
create function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;


-- ── Users ────────────────────────────────────────────────────────────────────

-- One profile per auth user; the role drives RLS.
create table public.profiles (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  full_name  text not null check (char_length(full_name) between 1 and 120),
  role       text not null default 'ops_lead' check (role in ('ops_lead', 'admin')),
  created_at timestamptz not null default now()
);


-- ── Catalog ──────────────────────────────────────────────────────────────────

create table public.suppliers (
  id                    bigint generated always as identity primary key,
  code                  text not null unique check (char_length(code) between 1 and 20),
  name                  text not null check (char_length(name) between 1 and 120),
  city                  text not null check (char_length(city) between 1 and 80),
  country               text not null check (char_length(country) between 1 and 80),
  quoted_lead_time_days integer not null check (quoted_lead_time_days between 1 and 365),
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);

create table public.products (
  id         bigint generated always as identity primary key,
  sku        text not null unique check (char_length(sku) between 1 and 40),
  name       text not null check (char_length(name) between 1 and 160),
  category   text not null check (char_length(category) between 1 and 80),
  unit_price numeric(10, 2) not null check (unit_price >= 0),
  is_active  boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Which suppliers can supply each product, at what cost and order size.
create table public.supplier_products (
  product_id  bigint not null references public.products (id) on delete cascade,
  supplier_id bigint not null references public.suppliers (id) on delete cascade,
  unit_cost   numeric(10, 2) not null check (unit_cost >= 0),
  moq         integer not null check (moq > 0),
  case_pack   integer not null check (case_pack > 0),
  is_primary  boolean not null default false,
  updated_at  timestamptz not null default now(),
  primary key (product_id, supplier_id)
);
create index supplier_products_supplier_idx on public.supplier_products (supplier_id);
-- At most one primary supplier per product.
create unique index supplier_products_one_primary_idx on public.supplier_products (product_id) where is_primary;


-- ── Stock and sales ──────────────────────────────────────────────────────────

-- Current stock, one row per product (one row per product and warehouse if warehouses are added).
create table public.inventory (
  product_id bigint primary key references public.products (id) on delete cascade,
  on_hand    integer not null check (on_hand >= 0),
  updated_at timestamptz not null default now()
);

-- Units sold per product, day and channel. Natural key makes imports idempotent (upsert).
create table public.sales_daily (
  product_id bigint not null references public.products (id) on delete cascade,
  sale_date  date not null,
  channel    text not null check (channel in ('retail', 'web')),
  units      integer not null check (units >= 0),
  primary key (product_id, sale_date, channel)
);
create index sales_daily_date_idx on public.sales_daily (sale_date);

-- Manual stock corrections: stock is never overwritten silently.
create table public.stock_adjustments (
  id           bigint generated always as identity primary key,
  product_id   bigint not null references public.products (id) on delete cascade,
  previous_qty integer not null check (previous_qty >= 0),
  counted_qty  integer not null check (counted_qty >= 0),
  delta        integer generated always as (counted_qty - previous_qty) stored,
  reason       text not null check (reason in ('cycle_count', 'damaged', 'returned', 'other')),
  note         text check (char_length(note) <= 500),
  user_id      uuid references auth.users (id) on delete set null,
  created_at   timestamptz not null default now()
);
create index stock_adjustments_product_idx on public.stock_adjustments (product_id, created_at desc);


-- ── Purchase orders ──────────────────────────────────────────────────────────

create table public.purchase_orders (
  id          bigint generated always as identity primary key,
  po_number   text not null unique check (char_length(po_number) between 1 and 40),
  supplier_id bigint not null references public.suppliers (id),
  status      text not null check (status in ('open', 'received', 'cancelled')),
  ordered_at  date not null,
  expected_at date not null,
  received_at date,
  check (expected_at >= ordered_at),
  -- A received order has a received date; open or cancelled orders don't.
  check ((status = 'received') = (received_at is not null)),
  check (received_at is null or received_at >= ordered_at)
);
create index purchase_orders_supplier_idx on public.purchase_orders (supplier_id);
create index purchase_orders_open_idx on public.purchase_orders (expected_at) where status = 'open';

create table public.purchase_order_lines (
  po_id      bigint not null references public.purchase_orders (id) on delete cascade,
  product_id bigint not null references public.products (id),
  qty        integer not null check (qty > 0),
  primary key (po_id, product_id)
);
create index purchase_order_lines_product_idx on public.purchase_order_lines (product_id);


-- ── Settings ─────────────────────────────────────────────────────────────────

-- Single row (id is always true): business date, thresholds and ROI assumptions, editable by admin.
create table public.settings (
  id                    boolean primary key default true check (id),
  business_date         date not null default '2026-12-15',
  service_level         numeric(4, 3) not null default 0.95 check (service_level > 0.5 and service_level < 1),
  review_period_days    integer not null default 30 check (review_period_days between 1 and 180),
  excess_cover_days     integer not null default 120 check (excess_cover_days between 30 and 730),
  carrying_cost_rate    numeric(4, 3) not null default 0.25 check (carrying_cost_rate between 0 and 1),
  planner_hours_per_week numeric(5, 1) not null default 10 check (planner_hours_per_week between 0 and 80),
  planner_hourly_cost   numeric(8, 2) not null default 45 check (planner_hourly_cost >= 0),
  app_cost_per_year     numeric(12, 2) not null default 30000 check (app_cost_per_year >= 0),
  updated_at            timestamptz not null default now(),
  updated_by            uuid references auth.users (id) on delete set null
);
insert into public.settings default values;


-- ── Ops actions ──────────────────────────────────────────────────────────────

-- Latest decision on an alert (one row per product and reason; history goes to audit_log).
create table public.alert_actions (
  product_id    bigint not null references public.products (id) on delete cascade,
  reason        text not null check (reason in ('stockout', 'excess', 'late_supplier')),
  status        text not null check (status in ('handled', 'snoozed')),
  snoozed_until date,
  note          text check (char_length(note) <= 500),
  user_id       uuid references auth.users (id) on delete set null,
  created_at    timestamptz not null default now(),
  primary key (product_id, reason),
  check ((status = 'snoozed') = (snoozed_until is not null))
);


-- ── Store (simulated) ────────────────────────────────────────────────────────

-- idempotency_key: generated by the browser per checkout, so a double click creates one order.
create table public.store_orders (
  id              bigint generated always as identity primary key,
  idempotency_key uuid not null unique,
  total           numeric(12, 2) not null check (total >= 0),
  created_at      timestamptz not null default now()
);

create table public.store_order_lines (
  order_id   bigint not null references public.store_orders (id) on delete cascade,
  product_id bigint not null references public.products (id),
  qty        integer not null check (qty between 1 and 100),
  unit_price numeric(10, 2) not null check (unit_price >= 0),
  primary key (order_id, product_id)
);


-- ── Imports and audit ────────────────────────────────────────────────────────

create table public.import_batches (
  id          bigint generated always as identity primary key,
  dataset     text not null check (dataset in
                ('suppliers', 'products', 'supplier_products', 'inventory', 'sales', 'purchase_orders')),
  file_name   text not null check (char_length(file_name) between 1 and 255),
  file_hash   text not null,
  rows_ok     integer not null default 0 check (rows_ok >= 0),
  rows_failed integer not null default 0 check (rows_failed >= 0),
  errors      jsonb not null default '[]',
  user_id     uuid references auth.users (id) on delete set null,
  created_at  timestamptz not null default now()
);

-- Every write is recorded here (who, what, before/after). Shown in the Activity log.
create table public.audit_log (
  id         bigint generated always as identity primary key,
  user_id    uuid references auth.users (id) on delete set null,
  action     text not null,
  entity     text not null,
  entity_id  text,
  details    jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index audit_log_created_idx on public.audit_log (created_at desc);


-- ── updated_at triggers ──────────────────────────────────────────────────────

create trigger suppliers_updated_at before update on public.suppliers
  for each row execute function public.set_updated_at();
create trigger products_updated_at before update on public.products
  for each row execute function public.set_updated_at();
create trigger supplier_products_updated_at before update on public.supplier_products
  for each row execute function public.set_updated_at();
create trigger inventory_updated_at before update on public.inventory
  for each row execute function public.set_updated_at();
create trigger settings_updated_at before update on public.settings
  for each row execute function public.set_updated_at();
