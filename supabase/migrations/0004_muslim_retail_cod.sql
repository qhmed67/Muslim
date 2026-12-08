-- MUSLIM retail checkout. Legacy price tiers and payment columns remain for compatibility.

alter table public.products
  add column if not exists retail_price_piasters integer
    check (retail_price_piasters is null or retail_price_piasters >= 0);

create table if not exists public.product_variants (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  size text not null check (length(size) between 1 and 16),
  color text not null check (length(color) between 1 and 40),
  stock integer not null default 0 check (stock >= 0),
  unique (product_id, size, color)
);

alter table public.product_variants enable row level security;
drop policy if exists product_variants_public_read on public.product_variants;
create policy product_variants_public_read on public.product_variants
  for select to anon, authenticated using (
    exists (select 1 from public.products p where p.id = product_id and p.active)
  );
grant select on public.product_variants to anon, authenticated;

alter table public.orders
  add column if not exists city_area text,
  add column if not exists building_apartment text,
  add column if not exists landmark text,
  add column if not exists delivery_fee_configured boolean,
  add column if not exists payment_mode text,
  add column if not exists delivery_fee_piasters integer,
  add column if not exists total_piasters integer;

update public.orders
set payment_mode = 'deposit',
    delivery_fee_piasters = 0,
    delivery_fee_configured = false,
    total_piasters = subtotal_piasters
where payment_mode is null or delivery_fee_piasters is null or total_piasters is null;

alter table public.orders
  alter column payment_mode set default 'cod',
  alter column payment_mode set not null,
  alter column delivery_fee_piasters set default 0,
  alter column delivery_fee_piasters set not null,
  alter column delivery_fee_configured set default false,
  alter column delivery_fee_configured set not null,
  alter column total_piasters set not null;

alter table public.orders
  add constraint orders_payment_mode_check check (payment_mode in ('cod', 'deposit')),
  add constraint orders_delivery_fee_nonnegative check (delivery_fee_piasters >= 0),
  add constraint orders_total_nonnegative check (total_piasters >= 0);

create index if not exists product_variants_product_idx on public.product_variants (product_id);

insert into public.app_config (key, value, is_public)
values ('payment_mode', '"cod"'::jsonb, true)
on conflict (key) do update set value = excluded.value, is_public = excluded.is_public;

insert into public.app_config (key, value, is_public)
values ('delivery_fees_egp', '{"القاهرة":null,"الجيزة":null,"الإسكندرية":null,"الدقهلية":null,"الشرقية":null,"القليوبية":null,"المنوفية":null,"الغربية":null,"كفر الشيخ":null,"البحيرة":null,"دمياط":null,"بورسعيد":null,"الإسماعيلية":null,"السويس":null,"شمال سيناء":null,"جنوب سيناء":null,"الفيوم":null,"بني سويف":null,"المنيا":null,"أسيوط":null,"سوهاج":null,"قنا":null,"الأقصر":null,"أسوان":null,"البحر الأحمر":null,"الوادي الجديد":null,"مطروح":null}'::jsonb, true)
on conflict (key) do nothing;

-- Reserve inventory and persist the server-priced COD order in one transaction.
create or replace function public.create_cod_order(
  p_code text,
  p_public_token text,
  p_idempotency_key uuid,
  p_customer jsonb,
  p_items jsonb,
  p_utm jsonb default '{}'::jsonb,
  p_ip_hash text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  existing_order public.orders;
  duplicate_order_code text;
  payment_mode_config text;
  fee_config jsonb;
  delivery_fee integer := 0;
  delivery_fee_configured boolean := false;
  current_item jsonb;
  product_row record;
  line_total integer;
  deposit_percent numeric := 0;
  subtotal integer := 0;
  line_items jsonb := '[]'::jsonb;
  new_order public.orders;
  current_qty integer;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_idempotency_key::text, 0));
  perform pg_advisory_xact_lock(hashtextextended(p_customer->>'phone', 1));

  select value #>> '{}' into payment_mode_config
    from public.app_config where key = 'payment_mode';
  if coalesce(payment_mode_config, 'cod') not in ('cod', 'deposit') then
    raise exception using errcode = 'P0001', message = 'unsupported_payment_mode';
  end if;
  -- A deposit collects the transfer that reserves the stock; `cod` collects
  -- nothing up front. The percentage is admin config, never hardcoded here.
  select coalesce((value #>> '{}')::numeric, 0) into deposit_percent
    from public.app_config where key = 'deposit_percent';
  deposit_percent := coalesce(deposit_percent, 0);
  select value into fee_config from public.app_config where key = 'delivery_fees_egp';
  if fee_config ? (p_customer->>'governorate')
    and jsonb_typeof(fee_config->(p_customer->>'governorate')) = 'number' then
    delivery_fee := ((fee_config->>(p_customer->>'governorate'))::numeric * 100)::integer;
    delivery_fee_configured := true;
  end if;

  select * into existing_order from public.orders
   where idempotency_key = p_idempotency_key::text;
  if found then
    return jsonb_build_object(
      'ok', true, 'created', false, 'code', existing_order.code,
      'token', existing_order.public_token, 'status', existing_order.status,
      'subtotalPiasters', existing_order.subtotal_piasters,
      'deliveryFeePiasters', existing_order.delivery_fee_piasters,
      'deliveryFeeConfigured', existing_order.delivery_fee_configured,
      'paymentMode', existing_order.payment_mode,
      'depositPiasters', existing_order.deposit_piasters,
      'expiresAt', existing_order.expires_at,
      'totalPiasters', existing_order.total_piasters,
      'items', coalesce((
        select jsonb_agg(jsonb_build_object(
          'name', oi.product_name,
          'size', oi.variant->>'size',
          'color', oi.variant->>'color',
          'qty', oi.qty,
          'unitPricePiasters', oi.unit_price_piasters,
          'lineTotalPiasters', oi.line_total_piasters
        ) order by oi.id)
        from public.order_items oi where oi.order_id = existing_order.id
      ), '[]'::jsonb)
    );
  end if;

  select o.code into duplicate_order_code
    from public.orders o
   where o.phone = p_customer->>'phone'
     and o.created_at >= now() - interval '10 minutes'
     and o.status <> 'cancelled'
     and (
       select jsonb_agg(jsonb_build_object(
         'slug', p.slug, 'size', oi.variant->>'size',
         'color', oi.variant->>'color', 'qty', oi.qty
       ) order by p.slug, oi.variant->>'size', oi.variant->>'color')
         from public.order_items oi
         join public.products p on p.id = oi.product_id
        where oi.order_id = o.id
     ) = (
       select jsonb_agg(jsonb_build_object(
         'slug', item->>'slug', 'size', item->>'size',
         'color', item->>'color', 'qty', (item->>'qty')::integer
       ) order by item->>'slug', item->>'size', item->>'color')
         from jsonb_array_elements(p_items) item
     )
   limit 1;
  if duplicate_order_code is not null then
    raise exception using errcode = 'P0001', message = 'duplicate_order',
      detail = jsonb_build_object('code', duplicate_order_code)::text;
  end if;

  -- Acquire every requested lock in a stable order to avoid cross-order deadlocks.
  perform v.id
    from public.product_variants v
    join public.products p on p.id = v.product_id and p.active
    join jsonb_array_elements(p_items) requested(item)
      on p.slug = requested.item->>'slug'
     and v.size = requested.item->>'size'
     and v.color = requested.item->>'color'
   order by v.id
   for update of v;

  for current_item in select value from jsonb_array_elements(p_items)
  loop
    select p.id as product_id, p.slug, p.name_ar, p.retail_price_piasters,
           v.id as variant_id, v.stock
      into product_row
      from public.products p
      join public.product_variants v on v.product_id = p.id
     where p.slug = current_item->>'slug'
       and p.active
       and v.size = current_item->>'size'
       and v.color = current_item->>'color';

    if not found then
      raise exception using errcode = 'P0001', message = 'variant_unavailable',
        detail = jsonb_build_object('slug', current_item->>'slug',
          'size', current_item->>'size', 'color', current_item->>'color', 'available', 0)::text;
    end if;

    if product_row.retail_price_piasters is null or product_row.retail_price_piasters <= 0 then
      raise exception using errcode = 'P0001', message = 'price_unavailable',
        detail = jsonb_build_object('slug', product_row.slug)::text;
    end if;

    current_qty := (current_item->>'qty')::integer;
    if current_qty > product_row.stock then
      raise exception using errcode = 'P0001', message = 'insufficient_stock',
        detail = jsonb_build_object('slug', product_row.slug,
          'name', product_row.name_ar, 'size', current_item->>'size',
          'color', current_item->>'color', 'available', product_row.stock)::text;
    end if;

    line_total := current_qty * product_row.retail_price_piasters;
    subtotal := subtotal + line_total;
    line_items := line_items || jsonb_build_array(jsonb_build_object(
      'productId', product_row.product_id,
      'variantId', product_row.variant_id,
      'slug', product_row.slug,
      'name', product_row.name_ar,
      'size', current_item->>'size',
      'color', current_item->>'color',
      'qty', current_qty,
      'unitPricePiasters', product_row.retail_price_piasters,
      'lineTotalPiasters', line_total
    ));

    update public.product_variants
       set stock = stock - current_qty
     where id = product_row.variant_id;
  end loop;

  insert into public.orders (
    code, public_token, status, customer_name, phone, governorate, address,
    city_area, building_apartment, landmark, notes, subtotal_piasters,
    deposit_piasters, total_piasters, delivery_fee_piasters, delivery_fee_configured, payment_mode,
    idempotency_key, requires_manual_quote, expires_at, utm, ip_hash
  ) values (
    p_code, p_public_token, 'submitted', p_customer->>'name', p_customer->>'phone',
    p_customer->>'governorate', p_customer->>'street_address',
    p_customer->>'city_area', p_customer->>'building_apartment',
    nullif(p_customer->>'landmark', ''), nullif(p_customer->>'notes', ''),
    subtotal, 0, subtotal + delivery_fee, delivery_fee, delivery_fee_configured,
    coalesce(payment_mode_config, 'cod'), p_idempotency_key::text, false, null,
    coalesce(p_utm, '{}'::jsonb), p_ip_hash
  ) returning * into new_order;

  -- Reserve the stock against a transfer when the shop asks for a deposit.
  if new_order.payment_mode = 'deposit' and deposit_percent > 0 then
    update public.orders
       set deposit_piasters = ceil(subtotal * deposit_percent / 100.0)::integer,
           status = 'awaiting_payment',
           expires_at = now() + interval '48 hours'
     where id = new_order.id
     returning * into new_order;
  end if;

  insert into public.order_items (
    order_id, product_id, product_name, variant, qty, unit_price_piasters
  )
  select new_order.id, (item->>'productId')::uuid, item->>'name',
         jsonb_build_object('variant_id', item->>'variantId', 'size', item->>'size', 'color', item->>'color'),
         (item->>'qty')::integer, (item->>'unitPricePiasters')::integer
    from jsonb_array_elements(line_items) item;

  insert into public.order_events (order_id, from_status, to_status, actor, note)
  values (new_order.id, null, 'submitted', 'system',
          format('%s order created', upper(new_order.payment_mode)));

  return jsonb_build_object(
    'ok', true, 'created', true, 'code', new_order.code,
    'token', new_order.public_token, 'status', new_order.status,
    'subtotalPiasters', new_order.subtotal_piasters,
    'deliveryFeePiasters', new_order.delivery_fee_piasters,
    'deliveryFeeConfigured', new_order.delivery_fee_configured,
    'totalPiasters', new_order.total_piasters,
    -- The confirmation ticket shows what is due now (a deposit for transfer
    -- orders) and which mode it was placed in, so it never has to guess.
    'paymentMode', new_order.payment_mode,
    'depositPiasters', new_order.deposit_piasters,
    'expiresAt', new_order.expires_at,
    'items', line_items
  );
end;
$$;

revoke all on function public.create_cod_order(text, text, uuid, jsonb, jsonb, jsonb, text) from public;
grant execute on function public.create_cod_order(text, text, uuid, jsonb, jsonb, jsonb, text) to service_role;

-- Keep the existing state machine and admin/Telegram entry points. Release reserved
-- inventory only on the first transition to cancelled while the order row is locked.
create or replace function public.apply_order_transition(
  p_code text,
  p_to order_status,
  p_actor text,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  current_order public.orders;
  previous_status order_status;
  allowed boolean;
  order_line record;
begin
  select * into current_order from public.orders where code = p_code for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;

  previous_status := current_order.status;
  if previous_status = p_to then
    return jsonb_build_object('ok', true, 'applied', false, 'status', previous_status, 'id', current_order.id);
  end if;

  allowed := case
    when previous_status = 'submitted' then
      p_to in ('quoted', 'awaiting_payment', 'cancelled')
      or (current_order.payment_mode = 'cod' and p_to = 'in_production')
    when previous_status = 'quoted' then p_to in ('awaiting_payment', 'cancelled')
    when previous_status = 'awaiting_payment' then
      p_to in ('proof_uploaded', 'expired', 'cancelled')
      or (current_order.payment_mode = 'cod' and p_to = 'in_production')
    when previous_status = 'proof_uploaded' then p_to in ('paid', 'awaiting_payment', 'cancelled')
    when previous_status = 'paid' then p_to in ('in_production', 'cancelled')
    when previous_status = 'in_production' then p_to in ('ready', 'cancelled')
    when previous_status = 'ready' then p_to = 'delivered'
    else false
  end;

  if not allowed then
    return jsonb_build_object('ok', false, 'error', 'invalid_transition', 'status', previous_status);
  end if;

  update public.orders set status = p_to, updated_at = now() where id = current_order.id;
  insert into public.order_events (order_id, from_status, to_status, actor, note)
  values (current_order.id, previous_status, p_to, p_actor, p_note);

  if p_to = 'cancelled' then
    for order_line in
      select variant->>'variant_id' as variant_id, sum(qty)::integer as qty
        from public.order_items
       where order_id = current_order.id and variant ? 'variant_id'
       group by variant->>'variant_id'
    loop
      update public.product_variants
         set stock = stock + order_line.qty
       where id = order_line.variant_id::uuid;
    end loop;
  end if;

  return jsonb_build_object(
    'ok', true, 'applied', true, 'status', p_to, 'previous', previous_status, 'id', current_order.id
  );
end;
$$;

revoke all on function public.apply_order_transition(text, order_status, text, text) from public;
grant execute on function public.apply_order_transition(text, order_status, text, text) to service_role;
