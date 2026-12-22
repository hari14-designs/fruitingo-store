-- 0010: chat_conversations + chat_messages — persistent Fruity AI history.
-- Run in Supabase SQL editor or via `supabase db push` AFTER approval.
--
-- Access model: RLS enabled with NO client-facing policies → all reads and
-- writes go through the service-role API routes, which verify ownership
-- against the customer session on every call. Same pattern as
-- login_attempts (migration 0009).

create table if not exists public.chat_conversations (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers(id) on delete cascade,
  title text not null default 'New conversation',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.chat_conversations(id) on delete cascade,
  customer_id uuid not null references public.customers(id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null,
  created_at timestamptz not null default now()
);

create index if not exists chat_conversations_customer_idx
  on public.chat_conversations(customer_id, updated_at desc);
create index if not exists chat_messages_conversation_idx
  on public.chat_messages(conversation_id, created_at);

alter table public.chat_conversations enable row level security;
alter table public.chat_messages enable row level security;

-- No policies → anon/authenticated roles have zero direct access.
-- Service role bypasses RLS; API routes enforce customer_id ownership.
