do $$
declare
  fallback_commune_id uuid;
  fallback_neighborhood_id uuid;
begin
  insert into public.communes (name)
  values ('Migration Commune')
  on conflict (name) do update set name = excluded.name
  returning id into fallback_commune_id;

  insert into public.neighborhoods (commune_id, name)
  values (fallback_commune_id, 'Migration Neighborhood')
  on conflict (commune_id, name) do update set name = excluded.name
  returning id into fallback_neighborhood_id;

  update public.vendors
  set neighborhood_id = fallback_neighborhood_id
  where neighborhood_id is null;

  update public.orders o
  set neighborhood_id = v.neighborhood_id
  from public.vendors v
  where o.neighborhood_id is null
    and o.vendor_id = v.id
    and v.neighborhood_id is not null;

  update public.orders
  set neighborhood_id = fallback_neighborhood_id
  where neighborhood_id is null;
end $$;

alter table public.vendors
  alter column neighborhood_id set not null;

alter table public.orders
  alter column neighborhood_id set not null;