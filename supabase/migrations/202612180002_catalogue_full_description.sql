alter table public.products
  add column if not exists full_description text not null default '';

update public.products
set full_description = description
where full_description = '';
