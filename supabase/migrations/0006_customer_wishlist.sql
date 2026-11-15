-- 0006: persist customer wishlist as jsonb on customers.
-- Additive only; existing rows get an empty array. RLS unchanged
-- (customers_no_direct already denies all non-service-role access).

alter table public.customers
  add column if not exists wishlist jsonb not null default '[]'::jsonb;
