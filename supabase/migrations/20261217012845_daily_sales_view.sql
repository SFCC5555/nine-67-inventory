-- Daily sales per product for the year before the business date, as one row per product with a 365-day array
-- (retail + web, zero on days without sales). The app needs the whole history for every product; this returns
-- 200 rows in one request instead of ~65 pages of 1,000 sales rows.
-- security_invoker: the caller's RLS applies (users without a profile see nothing).

create view public.v_daily_sales
with (security_invoker = true) as
with window_days as (
  select (st.business_date - 365) as first_day, (st.business_date - 1) as last_day
  from public.settings st
),
totals as (
  select sd.product_id, sd.sale_date, sum(sd.units)::int as units
  from public.sales_daily sd, window_days w
  where sd.sale_date between w.first_day and w.last_day
  group by sd.product_id, sd.sale_date
)
select
  p.id        as product_id,
  w.first_day,
  array_agg(coalesce(t.units, 0) order by d.day) as units
from public.products p
cross join window_days w
cross join lateral generate_series(w.first_day, w.last_day, interval '1 day') as d(day)
left join totals t on t.product_id = p.id and t.sale_date = d.day::date
group by p.id, w.first_day;

grant select on public.v_daily_sales to authenticated;
