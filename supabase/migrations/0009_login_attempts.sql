-- 0009: login_attempts — DB-backed rate limiting for customer/admin logins.
-- Serverless-safe (no in-memory state). RLS deny-all: only service role touches it.

create table if not exists public.login_attempts (
  id uuid primary key default gen_random_uuid(),
  subject text not null,             -- 'customer_login' | 'admin_login'
  key text not null,                 -- 'customer:+91XXXXXXXXXX' | 'admin:username'
  attempted_at timestamptz not null default now()
);

create index if not exists login_attempts_lookup_idx
  on public.login_attempts(subject, key, attempted_at desc);

alter table public.login_attempts enable row level security;

create policy "login_attempts_no_direct" on public.login_attempts
  for all using (false) with check (false);
