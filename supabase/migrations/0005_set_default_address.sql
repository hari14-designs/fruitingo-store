-- 0005: atomic set-default-address RPC.
-- Guarantees at most one default address per customer in a single transaction.
-- SECURITY: revoke public execute — callable only via service role.

create or replace function public.set_default_address(p_customer uuid, p_address uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.customer_addresses
    set is_default = false, updated_at = now()
    where customer_id = p_customer;

  update public.customer_addresses
    set is_default = true, updated_at = now()
    where id = p_address and customer_id = p_customer;
end;
$$;

revoke all on function public.set_default_address(uuid, uuid) from public, anon, authenticated;
