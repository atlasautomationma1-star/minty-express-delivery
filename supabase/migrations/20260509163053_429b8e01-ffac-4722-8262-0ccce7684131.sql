create extension if not exists pgcrypto;

alter table public.master_products
  drop column if exists price_mad,
  add column if not exists measurement_unit text;

update public.master_products
set measurement_unit = coalesce(nullif(trim(measurement_unit), ''), 'Piece');

alter table public.master_products
  alter column measurement_unit set not null;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'master_products_measurement_unit_check'
      and conrelid = 'public.master_products'::regclass
  ) then
    alter table public.master_products
      add constraint master_products_measurement_unit_check
      check (measurement_unit in ('Kg', 'Liter', 'Piece', 'Pack'));
  end if;
end $$;

create table if not exists public.vendor_products (
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid not null references public.vendors(id) on delete cascade,
  master_product_id uuid not null references public.master_products(id) on delete cascade,
  vendor_price numeric(10, 2) not null check (vendor_price >= 0),
  is_available boolean not null default true,
  created_at timestamptz not null default now(),
  unique (vendor_id, master_product_id)
);

create index if not exists idx_vendor_products_vendor_id on public.vendor_products(vendor_id);
create index if not exists idx_vendor_products_master_product_id on public.vendor_products(master_product_id);

alter table public.vendor_products enable row level security;

-- Keep direct client access blocked for MVP; trusted server functions perform catalog writes.
do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'vendor_products' and policyname = 'vendor_products_deny_all_mvp'
  ) then
    create policy vendor_products_deny_all_mvp
      on public.vendor_products
      for all
      to anon, authenticated
      using (false)
      with check (false);
  end if;
end $$;