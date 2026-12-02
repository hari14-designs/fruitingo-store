-- Fruitingo initial schema
-- Run in Supabase SQL editor or via `supabase db push`.

create extension if not exists "pgcrypto";

-- ---------- customers ----------
create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  customer_id text unique not null,          -- legacy FR-XXXX id
  user_id text,
  mobile text unique not null,
  display_name text not null,
  email text,
  gender text,
  dob date,
  status text not null default 'Active' check (status in ('Active','Blocked')),
  password_hash text,                        -- never plaintext
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists customers_mobile_idx on public.customers(mobile);

-- ---------- admin_users ----------
create table if not exists public.admin_users (
  id uuid primary key default gen_random_uuid(),
  username text unique not null,
  password_hash text not null,
  email text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------- products ----------
create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  legacy_id text unique,                     -- fruitingo-250 etc.
  name text not null,
  price numeric(10,2) not null,
  strike_price numeric(10,2),
  weight text not null,
  description text,
  nutrition text,
  image_url text,
  rating numeric(2,1) default 0,
  reviews_count integer default 0,
  tag text,
  stock_status text default 'in-stock',
  stock_quantity integer default 0,
  nutrition_details jsonb,
  ingredients text,
  storage_instructions text,
  health_benefits jsonb,
  published boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists products_published_idx on public.products(published);

create table if not exists public.product_images (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  url text not null,
  sort_order integer default 0,
  created_at timestamptz not null default now()
);

-- ---------- orders ----------
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  order_id text unique not null,             -- FR-XXXXXX
  customer_id uuid references public.customers(id) on delete set null,
  customer_name text,
  customer_email text,
  customer_phone text,
  shipping_address text,
  subtotal numeric(10,2) not null default 0,
  discount numeric(10,2) not null default 0,
  total numeric(10,2) not null default 0,
  payment_method text,
  status text not null default 'Pending (COD)',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists orders_customer_idx on public.orders(customer_id);
create index if not exists orders_status_idx on public.orders(status);

create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  name text not null,
  weight text,
  price numeric(10,2) not null,
  qty integer not null default 1
);
create index if not exists order_items_order_idx on public.order_items(order_id);

-- ---------- customer_addresses ----------
create table if not exists public.customer_addresses (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers(id) on delete cascade,
  name text not null,
  phone text,
  street text,
  city text,
  district text,
  state text,
  pincode text,
  is_default boolean default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------- offers ----------
create table if not exists public.offers (
  id uuid primary key default gen_random_uuid(),
  code text unique not null,
  description text,
  discount_percent numeric(5,2) not null default 0,
  active boolean not null default true,
  min_order_value numeric(10,2) default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------- notifications ----------
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid references public.customers(id) on delete cascade, -- null = broadcast
  title text not null,
  message text not null,
  type text default 'General Announcement',
  read boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists notifications_customer_idx on public.notifications(customer_id);

-- ---------- reviews ----------
create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  legacy_id text unique,
  name text not null,
  role text,
  rating integer not null default 5 check (rating between 1 and 5),
  text text not null,
  avatar text,
  pinned boolean not null default false,
  created_at timestamptz not null default now()
);

-- ---------- contact_messages ----------
create table if not exists public.contact_messages (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text,
  phone text,
  message text not null,
  status text not null default 'New',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------- otp_verifications ----------
create table if not exists public.otp_verifications (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  purpose text not null default 'admin',
  otp_hash text not null,                  -- sha256 of OTP, never plaintext
  attempts integer not null default 0,
  max_attempts integer not null default 5,
  resend_count integer not null default 0,
  resend_window_start timestamptz,
  expires_at timestamptz not null,
  consumed_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists otp_email_purpose_idx on public.otp_verifications(email, purpose);
-- one active OTP per email+purpose
create unique index if not exists otp_active_unique
  on public.otp_verifications(email, purpose)
  where consumed_at is null;

-- ---------- application_settings ----------
create table if not exists public.application_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

-- ---------- updated_at trigger ----------
create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

do $$
declare t text;
begin
  foreach t in array array[
    'customers','admin_users','products','orders','customer_addresses',
    'offers','contact_messages','application_settings'
  ] loop
    execute format('drop trigger if exists touch_updated_at on public.%I', t);
    execute format('create trigger touch_updated_at before update on public.%I for each row execute function public.touch_updated_at()', t);
  end loop;
end $$;

-- ---------- Row Level Security ----------
alter table public.customers enable row level security;
alter table public.admin_users enable row level security;
alter table public.products enable row level security;
alter table public.product_images enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.customer_addresses enable row level security;
alter table public.offers enable row level security;
alter table public.notifications enable row level security;
alter table public.reviews enable row level security;
alter table public.contact_messages enable row level security;
alter table public.otp_verifications enable row level security;
alter table public.application_settings enable row level security;

-- Public read: published products, reviews, offers (active)
create policy "products_public_read" on public.products for select using (published = true);
create policy "product_images_public_read" on public.product_images for select using (true);
create policy "reviews_public_read" on public.reviews for select using (true);
create policy "offers_public_read" on public.offers for select using (active = true);
create policy "settings_public_read" on public.application_settings for select using (true);
create policy "contact_insert" on public.contact_messages for insert with check (true);
create policy "contact_admin_read" on public.contact_messages for select using (false); -- service role only

-- Customers: anon can register/login via service-role API routes only.
-- No direct anon table access; all customer CRUD goes through server routes.
create policy "customers_no_direct" on public.customers for all using (false) with check (false);
create policy "admin_users_no_direct" on public.admin_users for all using (false) with check (false);
create policy "orders_no_direct" on public.orders for all using (false) with check (false);
create policy "order_items_no_direct" on public.order_items for all using (false) with check (false);
create policy "addresses_no_direct" on public.customer_addresses for all using (false) with check (false);
create policy "notifications_no_direct" on public.notifications for all using (false) with check (false);
create policy "otp_no_direct" on public.otp_verifications for all using (false) with check (false);

-- Writes to products/offers/etc. are service-role only (admin API routes enforce auth).
create policy "products_no_write" on public.products for insert with check (false);
create policy "products_no_update" on public.products for update using (false);
create policy "products_no_delete" on public.products for delete using (false);
