-- Server scripts (service_role) read every other table and view; the new view was created after that grant.
grant select on public.v_daily_sales to service_role;
