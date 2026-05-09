alter table public.master_products enable row level security;
alter table public.orders enable row level security;

-- Restrict direct client access for now; app uses trusted server-side operations.
do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'master_products' and policyname = 'master_products_deny_all_mvp'
  ) then
    create policy master_products_deny_all_mvp
      on public.master_products
      for all
      to anon, authenticated
      using (false)
      with check (false);
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'orders' and policyname = 'orders_deny_all_mvp'
  ) then
    create policy orders_deny_all_mvp
      on public.orders
      for all
      to anon, authenticated
      using (false)
      with check (false);
  end if;
end $$;

-- Tighten vendor policies from open access to authenticated-only.
drop policy if exists vendors_select_mvp on public.vendors;
drop policy if exists vendors_insert_mvp on public.vendors;

create policy vendors_select_authenticated_mvp
  on public.vendors
  for select
  to authenticated
  using (auth.uid() is not null);

create policy vendors_insert_authenticated_mvp
  on public.vendors
  for insert
  to authenticated
  with check (auth.uid() is not null);