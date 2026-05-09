alter table public.master_products
  add column if not exists category text;

update public.master_products
set category = coalesce(nullif(trim(category), ''), 'Pantry');

alter table public.master_products
  alter column category set not null;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'master_products_category_check'
      and conrelid = 'public.master_products'::regclass
  ) then
    alter table public.master_products
      add constraint master_products_category_check
      check (category in ('Vegetables', 'Fruits', 'Dairy', 'Bakery', 'Pantry'));
  end if;
end $$;