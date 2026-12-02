-- 0004: persist customer first/last name (nullable, additive — preserves all rows)
alter table public.customers
  add column if not exists first_name text,
  add column if not exists last_name text;
