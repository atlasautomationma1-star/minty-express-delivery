alter table public.vendors enable row level security;

-- MVP policy: allow dashboard reads/writes for both anonymous and authenticated sessions.
-- Tighten this later to role-based checks once auth roles are fully wired.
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
