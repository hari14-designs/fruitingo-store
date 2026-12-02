-- 0005: atomic set-default-address RPC.
-- Guarantees at most one default address per customer in a single transaction,
-- with ownership validation, row locking, and per-customer concurrency protection.
-- SECURITY: callable only via service_role.

create or replace function public.set_default_address(p_customer uuid, p_address uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_address_id uuid;
begin
  -- Concurrency protection (customer level): lock the customer row so
  -- simultaneous set-default requests for the same customer serialize here.
  perform 1 from public.customers where id = p_customer for update;
  if not found then
    raise exception 'Customer not found';
  end if;

  -- Ownership + existence validation with row lock: FOR UPDATE locks the
  -- target address row for the rest of this transaction, so a concurrent
  -- DELETE cannot remove it between validation and the default swap.
  -- If the row is missing, foreign, or already deleted -> exception, no changes.
  select id into v_address_id
    from public.customer_addresses
    where id = p_address and customer_id = p_customer
    for update;
  if v_address_id is null then
    raise exception 'Address not found for this customer';
  end if;

  -- Atomic swap: clear all defaults for this customer, then set the new one.
  -- Both run under the address row lock + customer row lock, in one transaction.
  update public.customer_addresses
    set is_default = false, updated_at = now()
    where customer_id = p_customer and is_default = true;

  update public.customer_addresses
    set is_default = true, updated_at = now()
    where id = p_address and customer_id = p_customer;
end;
$$;

revoke all on function public.set_default_address(uuid, uuid) from public, anon, authenticated;
grant execute on function public.set_default_address(uuid, uuid) to service_role;
