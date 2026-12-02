-- 0007: order idempotency.
-- Nullable column + partial unique index: repeated requests carrying the same
-- idempotency_key can never create two orders. NULL keys (older clients) are
-- exempt from uniqueness.

alter table public.orders
  add column if not exists idempotency_key text;

create unique index if not exists orders_idempotency_key_idx
  on public.orders(idempotency_key)
  where idempotency_key is not null;
