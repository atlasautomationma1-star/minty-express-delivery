create extension if not exists pgcrypto;

alter table public.orders
  add column if not exists customer_phone text,
  add column if not exists customer_name text,
  add column if not exists delivery_notes text,
  add column if not exists item_count integer,
  add column if not exists order_items jsonb;

update public.orders set customer_phone = '+212600000000' where customer_phone is null;
update public.orders set customer_name = 'Customer' where customer_name is null;
update public.orders set delivery_notes = '' where delivery_notes is null;
update public.orders set item_count = 0 where item_count is null;
update public.orders set order_items = '[]'::jsonb where order_items is null;

alter table public.orders alter column customer_phone set not null;
alter table public.orders alter column customer_name set not null;
alter table public.orders alter column delivery_notes set not null;
alter table public.orders alter column item_count set not null;
alter table public.orders alter column item_count set default 0;
alter table public.orders alter column order_items set not null;
alter table public.orders alter column order_items set default '[]'::jsonb;

do $$
begin
  if exists (
    select 1
    from pg_constraint
    where conname = 'orders_status_check'
      and conrelid = 'public.orders'::regclass
  ) then
    alter table public.orders drop constraint orders_status_check;
  end if;
end $$;

alter table public.orders
  add constraint orders_status_check
  check (status in ('new', 'preparing', 'ready', 'delivered'));

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'orders_customer_phone_format_check'
      and conrelid = 'public.orders'::regclass
  ) then
    alter table public.orders
      add constraint orders_customer_phone_format_check
      check (customer_phone ~ '^\+212[0-9]{9}$');
  end if;
end $$;