create or replace function public.replace_cart(p_items jsonb)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_item jsonb;
  v_product public.products%rowtype;
  v_product_id text;
  v_quantity integer;
begin
  if v_user_id is null then
    raise exception 'Sign in before saving your cart.';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' then
    raise exception 'Your cart must be a JSON array.';
  end if;
  if jsonb_array_length(p_items) > 50 then
    raise exception 'Your cart must contain between 0 and 50 items.';
  end if;

  for v_item in select value from jsonb_array_elements(p_items) loop
    if jsonb_typeof(v_item) <> 'object' then
      raise exception 'Invalid cart item.';
    end if;
    v_product_id := v_item->>'product_id';
    if v_product_id is null or length(v_product_id) < 1 or length(v_product_id) > 100 then
      raise exception 'Invalid product in your cart.';
    end if;
    if coalesce(v_item->>'quantity', '') !~ '^[1-9][0-9]*$' then
      raise exception 'Invalid product quantity.';
    end if;
    v_quantity := (v_item->>'quantity')::integer;
    if v_quantity > 20 then
      raise exception 'Cart quantity cannot exceed 20 per item.';
    end if;
    if length(coalesce(v_item->>'size', '')) > 30 or length(coalesce(v_item->>'color', '')) > 50 then
      raise exception 'Invalid product options.';
    end if;

    select * into v_product
    from public.products
    where id = v_product_id and is_active;
    if not found then
      raise exception 'A product in your cart is no longer available.';
    end if;
    if v_product.stock < v_quantity then
      raise exception 'Not enough stock for %.', v_product.name;
    end if;
  end loop;

  delete from public.cart_items where user_id = v_user_id;
  insert into public.cart_items (user_id, product_id, quantity, size, color)
  select
    v_user_id,
    item->>'product_id',
    (item->>'quantity')::integer,
    nullif(item->>'size', ''),
    nullif(item->>'color', '')
  from jsonb_array_elements(p_items) as items(item);
end;
$$;

revoke all on function public.replace_cart(jsonb) from public, anon;
grant execute on function public.replace_cart(jsonb) to authenticated;

create or replace function public.create_order(p_address jsonb, p_items jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_order public.orders%rowtype;
  v_item jsonb;
  v_product public.products%rowtype;
  v_quantity integer;
  v_subtotal numeric(12,2) := 0;
  v_shipping numeric(12,2);
begin
  if v_user_id is null then
    raise exception 'Sign in before placing your order.';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' then
    raise exception 'Your cart must be a JSON array.';
  end if;
  if jsonb_array_length(p_items) = 0 or jsonb_array_length(p_items) > 50 then
    raise exception 'Your cart must contain between 1 and 50 items.';
  end if;
  if p_address is null or jsonb_typeof(p_address) <> 'object'
     or length(trim(coalesce(p_address->>'recipient_name', ''))) < 2
     or length(coalesce(p_address->>'recipient_name', '')) > 100
     or coalesce(p_address->>'phone', '') !~ '^[+0-9() -]{8,20}$'
     or length(trim(coalesce(p_address->>'line1', ''))) < 5
     or length(coalesce(p_address->>'line1', '')) > 200
     or length(coalesce(p_address->>'line2', '')) > 200
     or length(trim(coalesce(p_address->>'city', ''))) < 2
     or length(coalesce(p_address->>'city', '')) > 100
     or length(trim(coalesce(p_address->>'state', ''))) < 2
     or length(coalesce(p_address->>'state', '')) > 100
     or length(trim(coalesce(p_address->>'postal_code', ''))) < 4
     or length(coalesce(p_address->>'postal_code', '')) > 12 then
    raise exception 'Complete all required delivery details.';
  end if;

  for v_item in select value from jsonb_array_elements(p_items) loop
    if jsonb_typeof(v_item) <> 'object'
       or coalesce(v_item->>'product_id', '') = ''
       or length(coalesce(v_item->>'product_id', '')) > 100
       or coalesce(v_item->>'quantity', '') !~ '^[1-9][0-9]*$' then
      raise exception 'Invalid product in your cart.';
    end if;
    v_quantity := (v_item->>'quantity')::integer;
    if v_quantity > 20
       or length(coalesce(v_item->>'size', '')) > 30
       or length(coalesce(v_item->>'color', '')) > 50 then
      raise exception 'Invalid product quantity or options.';
    end if;
    select * into v_product
    from public.products
    where id = v_item->>'product_id' and is_active
    for update;
    if not found then
      raise exception 'A product in your cart is no longer available.';
    end if;
    if v_product.stock < v_quantity then
      raise exception 'Not enough stock for %.', v_product.name;
    end if;
    v_subtotal := v_subtotal + (v_product.price * v_quantity);
  end loop;

  v_shipping := case when v_subtotal >= 1999 then 0 else 99 end;
  insert into public.orders (user_id, order_reference, customer_name, phone, delivery_address, subtotal, shipping_amount, total_amount)
  values (
    v_user_id,
    'SS-' || to_char(now(), 'YYMMDD') || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)),
    trim(p_address->>'recipient_name'),
    trim(p_address->>'phone'),
    p_address,
    v_subtotal,
    v_shipping,
    v_subtotal + v_shipping
  ) returning * into v_order;

  for v_item in select value from jsonb_array_elements(p_items) loop
    v_quantity := (v_item->>'quantity')::integer;
    select * into v_product
    from public.products
    where id = v_item->>'product_id' and is_active
    for update;
    if not found or v_product.stock < v_quantity then
      raise exception 'Not enough stock for this order.';
    end if;
    insert into public.order_items (order_id, product_id, product_name, brand, unit_price, quantity, size, color, line_total)
    values (
      v_order.id,
      v_product.id,
      v_product.name,
      v_product.brand,
      v_product.price,
      v_quantity,
      nullif(v_item->>'size', ''),
      nullif(v_item->>'color', ''),
      v_product.price * v_quantity
    );
    update public.products set stock = stock - v_quantity where id = v_product.id;
  end loop;

  delete from public.cart_items where user_id = v_user_id;
  return jsonb_build_object('id', v_order.id, 'order_reference', v_order.order_reference, 'total_amount', v_order.total_amount);
end;
$$;

revoke all on function public.create_order(jsonb, jsonb) from public, anon;
grant execute on function public.create_order(jsonb, jsonb) to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('products', 'products', true, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update
set public = true;

drop policy if exists "Product images are public" on storage.objects;
drop policy if exists "Admins read product image metadata" on storage.objects;
create policy "Admins read product image metadata"
on storage.objects for select to authenticated
using (bucket_id = 'products' and public.is_admin());

drop policy if exists "Admins upload product images" on storage.objects;
create policy "Admins upload product images"
on storage.objects for insert to authenticated
with check (bucket_id = 'products' and public.is_admin());

drop policy if exists "Admins update product images" on storage.objects;
create policy "Admins update product images"
on storage.objects for update to authenticated
using (bucket_id = 'products' and public.is_admin())
with check (bucket_id = 'products' and public.is_admin());

drop policy if exists "Admins delete product images" on storage.objects;
create policy "Admins delete product images"
on storage.objects for delete to authenticated
using (bucket_id = 'products' and public.is_admin());

alter table public.orders
  add column if not exists checkout_request_id uuid;

create unique index if not exists orders_user_checkout_request_unique_idx
  on public.orders(user_id, checkout_request_id)
  where checkout_request_id is not null;

revoke all on function public.create_order(jsonb, jsonb) from public, anon, authenticated;

create or replace function public.create_order_once(
  p_address jsonb,
  p_items jsonb,
  p_request_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_order public.orders%rowtype;
  v_result jsonb;
begin
  if v_user_id is null then
    raise exception 'Sign in before placing an order.';
  end if;
  if p_request_id is null then
    raise exception 'A checkout request ID is required.';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_user_id::text || ':' || p_request_id::text, 0));
  select * into v_order
  from public.orders
  where user_id = v_user_id and checkout_request_id = p_request_id;
  if found then
    return jsonb_build_object(
      'id', v_order.id,
      'order_reference', v_order.order_reference,
      'total_amount', v_order.total_amount
    );
  end if;

  v_result := public.create_order(p_address, p_items);
  update public.orders
  set checkout_request_id = p_request_id
  where id = (v_result->>'id')::uuid and user_id = v_user_id;
  if not found then
    raise exception 'Could not associate the checkout request with its order.';
  end if;
  return v_result;
end;
$$;

revoke all on function public.create_order_once(jsonb, jsonb, uuid) from public, anon;
grant execute on function public.create_order_once(jsonb, jsonb, uuid) to authenticated;
