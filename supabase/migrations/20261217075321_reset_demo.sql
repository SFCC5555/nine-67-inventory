-- Reset the demo (admin only): clears what reviewers did that an import can't undo and restores default settings.
-- The app then re-imports the sample files, which restores stock, prices, supplier terms, sales and orders.
-- SECURITY DEFINER because app roles have no delete grants on purpose; the admin check is the first statement.
-- The audit log is kept and records the reset itself.
create function public.reset_demo()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user     uuid := auth.uid();
  v_alerts   integer;
  v_adjusted integer;
  v_orders   integer;
begin
  if v_user is null or (select role from public.profiles where user_id = v_user) is distinct from 'admin' then
    raise exception 'not_allowed';
  end if;

  delete from public.alert_actions;
  get diagnostics v_alerts = row_count;
  delete from public.stock_adjustments;
  get diagnostics v_adjusted = row_count;
  delete from public.store_order_lines;
  delete from public.store_orders;
  get diagnostics v_orders = row_count;
  delete from public.value_snapshots;

  -- Original planning defaults and ROI assumptions (the data date comes with the data and is left alone).
  update public.settings
  set service_level = 0.95, review_period_days = 30, excess_cover_days = 120, carrying_cost_rate = 0.25,
      planner_hours_per_week = 10, planner_hourly_cost = 45, app_cost_per_year = 30000, updated_by = v_user
  where id;

  insert into public.audit_log (user_id, action, entity, entity_id, details)
  values (v_user, 'reset', 'demo', null,
          jsonb_build_object('alert_actions', v_alerts, 'stock_adjustments', v_adjusted, 'store_orders', v_orders));

  return jsonb_build_object('alert_actions', v_alerts, 'stock_adjustments', v_adjusted, 'store_orders', v_orders);
end;
$$;

revoke execute on function public.reset_demo() from public, anon, authenticated;
grant execute on function public.reset_demo() to authenticated;
