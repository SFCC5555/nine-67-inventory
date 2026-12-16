-- Views (read models) and the two write functions that change stock.
-- Views use security_invoker so they respect the caller's RLS instead of the owner's privileges.
-- Grants for these objects live in the RLS migration.

-- ── Views ────────────────────────────────────────────────────────────────────

-- Real supplier reliability, measured from purchase-order history (not the quoted lead time).
create view public.v_supplier_performance
with (security_invoker = true) as
select
  s.id                    as supplier_id,
  s.code,
  s.name,
  s.city,
  s.country,
  s.quoted_lead_time_days,
  count(po.id) filter (where po.status = 'received')                                        as received_orders,
  round(avg((po.received_at <= po.expected_at)::int) filter (where po.status = 'received'), 3) as on_time_rate,
  round(avg(po.received_at - po.ordered_at) filter (where po.status = 'received'), 1)         as avg_actual_lead_time_days,
  round(avg(po.received_at - po.expected_at)
          filter (where po.status = 'received' and po.received_at > po.expected_at), 1)       as avg_delay_days_when_late
from public.suppliers s
left join public.purchase_orders po on po.supplier_id = s.id
group by s.id;

-- Stock on the way: one row per open PO line, flagged late against the business date.
create view public.v_inbound
with (security_invoker = true) as
select
  pol.product_id,
  po.id          as po_id,
  po.po_number,
  po.supplier_id,
  pol.qty,
  po.ordered_at,
  po.expected_at,
  po.expected_at < st.business_date                  as is_late,
  greatest(st.business_date - po.expected_at, 0)     as days_late
from public.purchase_order_lines pol
join public.purchase_orders po on po.id = pol.po_id
cross join public.settings st
where po.status = 'open';


-- ── place_store_order ────────────────────────────────────────────────────────
-- Simulated web checkout in one transaction: idempotent, never oversells, prices from the database.
-- p_lines: [{"product_id": 1, "qty": 2}, ...]. Called only by server code (service_role).
-- Errors (rolled back): invalid_lines, unknown_product, insufficient_stock (detail = sku).

create function public.place_store_order(p_idempotency_key uuid, p_lines jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_order_id      bigint;
  v_total         numeric(12, 2) := 0;
  v_business_date date;
  v_line          record;
  v_price         numeric(10, 2);
  v_sku           text;
begin
  if p_idempotency_key is null
     or jsonb_typeof(p_lines) <> 'array'
     or jsonb_array_length(p_lines) not between 1 and 20 then
    raise exception 'invalid_lines';
  end if;

  -- Idempotency: a repeated key returns the existing order and changes nothing.
  insert into public.store_orders (idempotency_key, total)
  values (p_idempotency_key, 0)
  on conflict (idempotency_key) do nothing
  returning id into v_order_id;

  if v_order_id is null then
    select id, total into v_order_id, v_total
    from public.store_orders where idempotency_key = p_idempotency_key;
    return jsonb_build_object('order_id', v_order_id, 'total', v_total, 'duplicate', true);
  end if;

  select business_date into v_business_date from public.settings;

  -- Sorted by product so concurrent orders lock rows in the same order (no deadlocks).
  for v_line in
    select (l ->> 'product_id')::bigint as product_id, sum((l ->> 'qty')::int) as qty
    from jsonb_array_elements(p_lines) l
    group by 1
    order by 1
  loop
    if v_line.product_id is null or v_line.qty is null or v_line.qty not between 1 and 100 then
      raise exception 'invalid_lines';
    end if;

    select unit_price, sku into v_price, v_sku
    from public.products where id = v_line.product_id and is_active;
    if not found then
      raise exception 'unknown_product';
    end if;

    -- The guard in WHERE makes the decrement atomic: two buyers of the last unit can't both succeed.
    update public.inventory
    set on_hand = on_hand - v_line.qty
    where product_id = v_line.product_id and on_hand >= v_line.qty;
    if not found then
      raise exception 'insufficient_stock' using detail = v_sku;
    end if;

    insert into public.store_order_lines (order_id, product_id, qty, unit_price)
    values (v_order_id, v_line.product_id, v_line.qty, v_price);

    -- The sale feeds demand like any other web sale.
    insert into public.sales_daily (product_id, sale_date, channel, units)
    values (v_line.product_id, v_business_date, 'web', v_line.qty)
    on conflict (product_id, sale_date, channel)
    do update set units = public.sales_daily.units + excluded.units;

    v_total := v_total + v_price * v_line.qty;
  end loop;

  update public.store_orders set total = v_total where id = v_order_id;

  insert into public.audit_log (user_id, action, entity, entity_id, details)
  values (null, 'store_order', 'store_orders', v_order_id::text,
          jsonb_build_object('lines', p_lines, 'total', v_total));

  return jsonb_build_object('order_id', v_order_id, 'total', v_total, 'duplicate', false);
end;
$$;


-- ── adjust_stock ─────────────────────────────────────────────────────────────
-- Manual stock correction by an ops user: records previous and counted quantity, reason and who did it.
-- Runs as definer (bypasses RLS) but checks the caller has a profile itself.
-- Errors: not_allowed, invalid_quantity, invalid_reason, unknown_product, no_change.

create function public.adjust_stock(p_product_id bigint, p_counted_qty integer, p_reason text, p_note text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user     uuid := auth.uid();
  v_previous integer;
  v_id       bigint;
begin
  if v_user is null or not exists (select 1 from public.profiles where user_id = v_user) then
    raise exception 'not_allowed';
  end if;
  if p_counted_qty is null or p_counted_qty < 0 or p_counted_qty > 10000000 then
    raise exception 'invalid_quantity';
  end if;
  if p_reason is null or p_reason not in ('cycle_count', 'damaged', 'returned', 'other') then
    raise exception 'invalid_reason';
  end if;
  if not exists (select 1 from public.products where id = p_product_id) then
    raise exception 'unknown_product';
  end if;

  -- A product without an inventory row starts at zero; then lock the row for this transaction.
  insert into public.inventory (product_id, on_hand) values (p_product_id, 0)
  on conflict (product_id) do nothing;
  select on_hand into v_previous from public.inventory where product_id = p_product_id for update;

  if v_previous = p_counted_qty then
    raise exception 'no_change';
  end if;

  insert into public.stock_adjustments (product_id, previous_qty, counted_qty, reason, note, user_id)
  values (p_product_id, v_previous, p_counted_qty, p_reason, nullif(trim(p_note), ''), v_user)
  returning id into v_id;

  update public.inventory set on_hand = p_counted_qty where product_id = p_product_id;

  insert into public.audit_log (user_id, action, entity, entity_id, details)
  values (v_user, 'stock_adjusted', 'inventory', p_product_id::text,
          jsonb_build_object('before', v_previous, 'after', p_counted_qty, 'reason', p_reason, 'adjustment_id', v_id));

  return jsonb_build_object('adjustment_id', v_id, 'previous_qty', v_previous,
                            'counted_qty', p_counted_qty, 'delta', p_counted_qty - v_previous);
end;
$$;
