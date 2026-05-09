create extension if not exists pgcrypto;

create table if not exists public.vendors (
  id uuid primary key default gen_random_uuid(),
  store_name text not null,
  owner_name text not null,
  phone_number text not null unique,
  assigned_zone text not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.master_products (
  id uuid primary key default gen_random_uuid(),
  product_name text not null,
  price_mad numeric(10, 2) not null check (price_mad >= 0),
  created_at timestamptz not null default now()
);

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid not null references public.vendors(id) on delete restrict,
  status text not null check (status in ('new', 'preparing', 'ready')),
  total_price numeric(10, 2) not null check (total_price >= 0),
  created_at timestamptz not null default now()
);

create index if not exists idx_orders_vendor_id on public.orders(vendor_id);
create index if not exists idx_orders_status on public.orders(status);
create index if not exists idx_vendors_created_at on public.vendors(created_at desc);

alter table public.vendors enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'vendors' and policyname = 'vendors_select_mvp'
  ) then
    create policy vendors_select_mvp
      on public.vendors
      for select
      to anon, authenticated
      using (true);
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'vendors' and policyname = 'vendors_insert_mvp'
  ) then
    create policy vendors_insert_mvp
      on public.vendors
      for insert
      to anon, authenticated
      with check (true);
  end if;
end $$;