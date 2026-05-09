create extension if not exists pgcrypto;

create table if not exists public.communes (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  created_at timestamptz not null default now()
);

create table if not exists public.neighborhoods (
  id uuid primary key default gen_random_uuid(),
  commune_id uuid not null references public.communes(id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now(),
  unique (commune_id, name)
);

create index if not exists idx_neighborhoods_commune_id on public.neighborhoods(commune_id);

alter table public.communes enable row level security;
alter table public.neighborhoods enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'communes' and policyname = 'communes_select_authenticated'
  ) then
    create policy communes_select_authenticated
      on public.communes
      for select
      to authenticated
      using (auth.uid() is not null);
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'neighborhoods' and policyname = 'neighborhoods_select_authenticated'
  ) then
    create policy neighborhoods_select_authenticated
      on public.neighborhoods
      for select
      to authenticated
      using (auth.uid() is not null);
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'communes' and policyname = 'communes_insert_authenticated'
  ) then
    create policy communes_insert_authenticated
      on public.communes
      for insert
      to authenticated
      with check (auth.uid() is not null);
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'neighborhoods' and policyname = 'neighborhoods_insert_authenticated'
  ) then
    create policy neighborhoods_insert_authenticated
      on public.neighborhoods
      for insert
      to authenticated
      with check (auth.uid() is not null);
  end if;
end $$;

alter table public.vendors
  add column if not exists neighborhood_id uuid references public.neighborhoods(id) on delete set null;

create index if not exists idx_vendors_neighborhood_id on public.vendors(neighborhood_id);

alter table public.orders
  add column if not exists neighborhood_id uuid references public.neighborhoods(id) on delete restrict;

create index if not exists idx_orders_neighborhood_id on public.orders(neighborhood_id);