-- 0008: atomic place_order RPC.
-- Validates products + stock, inserts order + items, and decrements
-- stock_quantity — all in ONE transaction under row locks.
-- Prevents overselling and guarantees order/stock consistency.
-- Returns the order_id (text). Idempotent via p_idempotency_key.
-- SECURITY: callable only via service_role.

create or replace function public.place_order(
  p_customer uuid,
  p_name text,
  p_email text,
  p_phone text,
  p_address text,
  p_items jsonb,               -- [{"legacy_id":"...","qty":2}, ...]
  p_payment_method text,
  p_status text,
  p_discount_percent numeric,
  p_idempotency_key text
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_item jsonb;
  v_prod record;
  v_qty int;
  v_subtotal numeric := 0;
  v_discount numeric := 0;
  v_total numeric := 0;
  v_items jsonb := '[]'::jsonb;
  v_order_id text;
  v_order_uuid uuid;
  v_existing text;
  v_attempt int := 0;
begin
  -- Idempotent replay: same key returns the original order.
  if p_idempotency_key is not null then
    select order_id into v_existing from public.orders
      where idempotency_key = p_idempotency_key;
    if found then
      return v_existing;
    end if;
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Cart is empty';
  end if;

  -- Validate every item and lock its product row FOR UPDATE so concurrent
  -- orders serialize on stock. Any failure aborts the whole transaction.
  for v_item in select * from jsonb_array_elements(p_items) loop
    v_qty := (v_item->>'qty')::int;
    if v_qty is null or v_qty < 1 or v_qty > 99 then
      raise exception 'Invalid quantity';
    end if;

    select p.id, p.legacy_id, p.name, p.weight, p.price, p.stock_quantity, p.stock_status, p.published
      into v_prod
      from public.products p
      where p.legacy_id = v_item->>'legacy_id'
      for update;

    if not found or v_prod.published = false then
      raise exception 'Product unavailable';
    end if;
    if v_prod.stock_status = 'out-of-stock' or coalesce(v_prod.stock_quantity, 0) <= 0 then
      raise exception '% is out of stock', v_prod.name;
    end if;
    if v_qty > v_prod.stock_quantity then
      raise exception 'Only % unit(s) of % available', v_prod.stock_quantity, v_prod.name;
    end if;

    v_subtotal := v_subtotal + (v_prod.price * v_qty);
    v_items := v_items || jsonb_build_object(
      'product_id', v_prod.id,
      'name', v_prod.name,
      'weight', coalesce(v_prod.weight, ''),
      'price', v_prod.price,
      'qty', v_qty
    );

    -- Decrement inside the same transaction; rolled back if anything fails.
    update public.products
      set stock_quantity = stock_quantity - v_qty, updated_at = now()
      where id = v_prod.id;
  end loop;

  v_discount := round(v_subtotal * coalesce(p_discount_percent, 0) / 100, 2);
  v_total := round(v_subtotal - v_discount, 2);

  -- Insert order with a unique FR-XXXXXX id (retry on collision).
  loop
    v_attempt := v_attempt + 1;
    v_order_id := 'FR-' || lpad((floor(random() * 900000) + 100000)::text, 6, '0');
    begin
      insert into public.orders (
        order_id, customer_id, customer_name, customer_email, customer_phone,
        shipping_address, subtotal, discount, total, payment_method, status,
        idempotency_key
      ) values (
        v_order_id, p_customer, p_name, p_email, p_phone,
        p_address, v_subtotal, v_discount, v_total, p_payment_method, p_status,
        p_idempotency_key
      )
      returning id into v_order_uuid;
      exit;
    exception
      when unique_violation then
        -- Idempotency-key race: another request with the same key committed first.
        if p_idempotency_key is not null then
          select order_id into v_existing from public.orders
            where idempotency_key = p_idempotency_key;
          if found then
            return v_existing;
          end if;
        end if;
        if v_attempt >= 5 then
          raise;
        end if;
    end;
  end loop;

  insert into public.order_items (order_id, product_id, name, weight, price, qty)
  select v_order_uuid,
         (i->>'product_id')::uuid,
         i->>'name',
         i->>'weight',
         (i->>'price')::numeric,
         (i->>'qty')::int
    from jsonb_array_elements(v_items) i;

  return v_order_id;
end;
$$;

revoke all on function public.place_order(uuid, text, text, text, text, jsonb, text, text, numeric, text)
  from public, anon, authenticated;
grant execute on function public.place_order(uuid, text, text, text, text, jsonb, text, text, numeric, text)
  to service_role;
