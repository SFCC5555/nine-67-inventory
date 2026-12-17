-- Change a product's primary supplier in one transaction: clear the old flag, set the new one. Two separate updates
-- from the app could leave the product without a primary if the second failed. SECURITY INVOKER: the caller's RLS
-- and grants still apply (only admins can update supplier_products); the audit trigger logs both rows.
create function public.set_primary_supplier(p_product_id bigint, p_supplier_id bigint)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if (select public.app_role()) is distinct from 'admin' then
    raise exception 'not_allowed';
  end if;
  if not exists (
    select 1 from public.supplier_products where product_id = p_product_id and supplier_id = p_supplier_id
  ) then
    raise exception 'unknown_supplier_product';
  end if;

  update public.supplier_products set is_primary = false
  where product_id = p_product_id and is_primary and supplier_id <> p_supplier_id;
  update public.supplier_products set is_primary = true
  where product_id = p_product_id and supplier_id = p_supplier_id and not is_primary;
end;
$$;

revoke execute on function public.set_primary_supplier(bigint, bigint) from public, anon, authenticated;
grant execute on function public.set_primary_supplier(bigint, bigint) to authenticated, service_role;
