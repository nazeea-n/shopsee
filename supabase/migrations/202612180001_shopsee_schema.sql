create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  phone text,
  role text not null default 'customer' check (role in ('customer', 'admin')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  slug text not null unique,
  description text,
  image_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.products (
  id text primary key,
  slug text not null unique,
  name text not null,
  brand text not null,
  category_id uuid not null references public.categories(id) on delete restrict,
  description text not null default '',
  full_description text not null default '',
  price numeric(12,2) not null check (price >= 0),
  original_price numeric(12,2) not null check (original_price >= price),
  rating numeric(2,1) not null default 0 check (rating between 0 and 5),
  review_count integer not null default 0 check (review_count >= 0),
  stock integer not null default 0 check (stock >= 0),
  image_url text,
  sizes text[] not null default '{}',
  colors text[] not null default '{}',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.addresses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  label text not null default 'Home',
  recipient_name text not null,
  phone text not null,
  line1 text not null,
  line2 text,
  city text not null,
  state text not null,
  postal_code text not null,
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.cart_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  product_id text not null references public.products(id) on delete cascade,
  quantity integer not null check (quantity > 0),
  size text,
  color text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.wishlist_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  product_id text not null references public.products(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (user_id, product_id)
);

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete restrict,
  order_reference text not null unique,
  status text not null default 'pending' check (status in ('pending', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled')),
  payment_method text not null default 'cash_on_delivery' check (payment_method = 'cash_on_delivery'),
  payment_status text not null default 'pending' check (payment_status in ('pending', 'paid', 'refunded')),
  customer_name text not null,
  phone text not null,
  delivery_address jsonb not null,
  subtotal numeric(12,2) not null check (subtotal >= 0),
  shipping_amount numeric(12,2) not null default 0 check (shipping_amount >= 0),
  total_amount numeric(12,2) not null check (total_amount = subtotal + shipping_amount),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  product_id text references public.products(id) on delete set null,
  product_name text not null,
  brand text not null,
  unit_price numeric(12,2) not null check (unit_price >= 0),
  quantity integer not null check (quantity > 0),
  size text,
  color text,
  line_total numeric(12,2) not null check (line_total = unit_price * quantity),
  created_at timestamptz not null default now()
);

create index if not exists products_category_active_idx on public.products(category_id, is_active);
create index if not exists products_brand_idx on public.products(brand);
create index if not exists products_created_at_idx on public.products(created_at desc);
create index if not exists addresses_user_idx on public.addresses(user_id);
create index if not exists cart_items_user_idx on public.cart_items(user_id);
create unique index if not exists cart_items_variant_unique_idx
  on public.cart_items (user_id, product_id, coalesce(size, ''), coalesce(color, ''));
create index if not exists wishlist_items_user_idx on public.wishlist_items(user_id);
create index if not exists orders_user_created_idx on public.orders(user_id, created_at desc);
create index if not exists orders_status_idx on public.orders(status);
create index if not exists order_items_order_idx on public.order_items(order_id);

create or replace function public.set_updated_at()
returns trigger language plpgsql set search_path = public as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from public.profiles p
    join auth.users u on u.id = p.id
    where p.id = (select auth.uid())
      and p.role = 'admin'
      and u.email_confirmed_at is not null
  );
$$;

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', ''));
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
for each row execute procedure public.handle_new_user();

do $$
declare table_name text;
begin
  foreach table_name in array array['profiles','categories','products','addresses','cart_items','orders'] loop
    execute format('drop trigger if exists set_updated_at on public.%I', table_name);
    execute format('create trigger set_updated_at before update on public.%I for each row execute procedure public.set_updated_at()', table_name);
  end loop;
end;
$$;

alter table public.profiles enable row level security;
alter table public.categories enable row level security;
alter table public.products enable row level security;
alter table public.addresses enable row level security;
alter table public.cart_items enable row level security;
alter table public.wishlist_items enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;

drop policy if exists "Profiles are visible to their owner or admin" on public.profiles;
create policy "Profiles are visible to their owner or admin" on public.profiles for select to authenticated
using ((select auth.uid()) = id or public.is_admin());
drop policy if exists "Customers update their own profile" on public.profiles;
create policy "Customers update their own profile" on public.profiles for update to authenticated
using ((select auth.uid()) = id) with check ((select auth.uid()) = id);
revoke update on public.profiles from authenticated;
grant update (full_name, phone) on public.profiles to authenticated;

drop policy if exists "Categories are public" on public.categories;
create policy "Categories are public" on public.categories for select using (true);
drop policy if exists "Admins manage categories" on public.categories;
create policy "Admins manage categories" on public.categories for all to authenticated
using (public.is_admin()) with check (public.is_admin());

drop policy if exists "Active products are public" on public.products;
create policy "Active products are public" on public.products for select using (is_active or public.is_admin());
drop policy if exists "Admins manage products" on public.products;
create policy "Admins manage products" on public.products for all to authenticated
using (public.is_admin()) with check (public.is_admin());

drop policy if exists "Customers manage their addresses" on public.addresses;
create policy "Customers manage their addresses" on public.addresses for all to authenticated
using ((select auth.uid()) = user_id or public.is_admin())
with check ((select auth.uid()) = user_id or public.is_admin());
drop policy if exists "Customers manage their cart" on public.cart_items;
create policy "Customers manage their cart" on public.cart_items for all to authenticated
using ((select auth.uid()) = user_id or public.is_admin())
with check ((select auth.uid()) = user_id or public.is_admin());
drop policy if exists "Customers manage their wishlist" on public.wishlist_items;
create policy "Customers manage their wishlist" on public.wishlist_items for all to authenticated
using ((select auth.uid()) = user_id or public.is_admin())
with check ((select auth.uid()) = user_id or public.is_admin());

drop policy if exists "Customers view their orders" on public.orders;
create policy "Customers view their orders" on public.orders for select to authenticated
using ((select auth.uid()) = user_id or public.is_admin());
drop policy if exists "Admins update order status" on public.orders;
create policy "Admins update order status" on public.orders for update to authenticated
using (public.is_admin()) with check (public.is_admin());
drop policy if exists "Customers view their order items" on public.order_items;
create policy "Customers view their order items" on public.order_items for select to authenticated
using (exists (select 1 from public.orders where orders.id = order_items.order_id and (orders.user_id = (select auth.uid()) or public.is_admin())));

grant select on public.categories, public.products to anon, authenticated;
grant usage on schema public to anon, authenticated;
grant insert, update, delete on public.categories, public.products to authenticated;
grant select on public.profiles to authenticated;
grant select, insert, update, delete on public.addresses, public.cart_items, public.wishlist_items to authenticated;
grant select, update on public.orders to authenticated;
grant select on public.order_items to authenticated;

create or replace function public.create_order(p_address jsonb, p_items jsonb)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_user_id uuid := auth.uid();
  v_order public.orders%rowtype;
  v_item jsonb;
  v_product public.products%rowtype;
  v_quantity integer;
  v_subtotal numeric(12,2) := 0;
  v_shipping numeric(12,2);
begin
  if v_user_id is null then raise exception 'Sign in before placing your order.'; end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then raise exception 'Your cart is empty.'; end if;
  if coalesce(p_address->>'recipient_name','') = '' or coalesce(p_address->>'phone','') = ''
     or coalesce(p_address->>'line1','') = '' or coalesce(p_address->>'city','') = ''
     or coalesce(p_address->>'state','') = '' or coalesce(p_address->>'postal_code','') = '' then
    raise exception 'Complete all required delivery details.';
  end if;

  for v_item in select value from jsonb_array_elements(p_items) loop
    v_quantity := (v_item->>'quantity')::integer;
    if v_quantity < 1 then raise exception 'Invalid product quantity.'; end if;
    select * into v_product from public.products
      where id = v_item->>'product_id' and is_active for update;
    if not found then raise exception 'A product in your cart is no longer available.'; end if;
    if v_product.stock < v_quantity then raise exception 'Not enough stock for %.', v_product.name; end if;
    v_subtotal := v_subtotal + (v_product.price * v_quantity);
  end loop;

  v_shipping := case when v_subtotal >= 1999 then 0 else 99 end;
  insert into public.orders (user_id, order_reference, customer_name, phone, delivery_address, subtotal, shipping_amount, total_amount)
  values (
    v_user_id,
    'SS-' || to_char(now(), 'YYMMDD') || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)),
    p_address->>'recipient_name', p_address->>'phone', p_address,
    v_subtotal, v_shipping, v_subtotal + v_shipping
  ) returning * into v_order;

  for v_item in select value from jsonb_array_elements(p_items) loop
    v_quantity := (v_item->>'quantity')::integer;
    select * into v_product from public.products where id = v_item->>'product_id' and is_active for update;
    if v_product.stock < v_quantity then raise exception 'Not enough stock for %.', v_product.name; end if;
    insert into public.order_items (order_id, product_id, product_name, brand, unit_price, quantity, size, color, line_total)
    values (v_order.id, v_product.id, v_product.name, v_product.brand, v_product.price, v_quantity,
      nullif(v_item->>'size',''), nullif(v_item->>'color',''), v_product.price * v_quantity);
    update public.products set stock = stock - v_quantity where id = v_product.id;
  end loop;

  return jsonb_build_object('id', v_order.id, 'order_reference', v_order.order_reference, 'total_amount', v_order.total_amount);
end;
$$;

revoke all on function public.create_order(jsonb, jsonb) from public, anon;
grant execute on function public.create_order(jsonb, jsonb) to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('products', 'products', true, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = true;
drop policy if exists "Product images are public" on storage.objects;
create policy "Product images are public" on storage.objects for select using (bucket_id = 'products');
drop policy if exists "Admins upload product images" on storage.objects;
create policy "Admins upload product images" on storage.objects for insert to authenticated
with check (bucket_id = 'products' and public.is_admin());
drop policy if exists "Admins update product images" on storage.objects;
create policy "Admins update product images" on storage.objects for update to authenticated
using (bucket_id = 'products' and public.is_admin()) with check (bucket_id = 'products' and public.is_admin());
drop policy if exists "Admins delete product images" on storage.objects;
create policy "Admins delete product images" on storage.objects for delete to authenticated
using (bucket_id = 'products' and public.is_admin());
