-- Session tables for customer + admin auth tokens.
-- Tokens are stored SHA-256 hashed; raw token only lives in the client.

create table if not exists public.customer_sessions (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers(id) on delete cascade,
  token_hash text unique not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index if not exists customer_sessions_token_idx on public.customer_sessions(token_hash);

create table if not exists public.admin_sessions (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid not null references public.admin_users(id) on delete cascade,
  token_hash text unique not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index if not exists admin_sessions_token_idx on public.admin_sessions(token_hash);

alter table public.customer_sessions enable row level security;
alter table public.admin_sessions enable row level security;
create policy "sessions_no_direct" on public.customer_sessions for all using (false) with check (false);
create policy "admin_sessions_no_direct" on public.admin_sessions for all using (false) with check (false);

-- Admin login helper: constant-time-ish password check done in app layer;
-- this function just fetches admin by username for server use.
create or replace function public.get_admin_by_username(p_username text)
returns public.admin_users
language sql
security definer
set search_path = public
as $$
  select * from public.admin_users where username = p_username limit 1;
$$;
