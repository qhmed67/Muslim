-- 0013: admin-controlled delivery pricing (zones + weight) and customer-owned orders.
--
-- Two things the owner asked for:
--   1. The customer must see his own orders and their status, so an order needs an
--      owner and that owner needs a read policy.
--   2. The admin groups governorates into zones and sets a price per zone, optionally
--      with a weight surcharge. Nothing about pricing is hardcoded here: every fee
--      column is nullable and NULL means "the admin has not priced this yet", which
--      the storefront renders as "رسوم التوصيل تتأكد بالتواصل معك" instead of a
--      made-up number.
--
-- The old app_config.delivery_fees_egp map (0004) stays in place for compatibility but
-- is no longer read by checkout or by create_cod_order. Zones replace it.

/* ---------------------------------------------------------------- zones */

create table if not exists public.delivery_zones (
  id uuid primary key default gen_random_uuid(),
  name_ar text not null check (length(trim(name_ar)) between 1 and 60),
  -- Governorate names exactly as they appear in src/features/checkout/governorates.ts.
  governorates text[] not null default '{}',
  -- NULL = not priced yet. 0 is a real price (free delivery) and is treated as such.
  base_fee_piasters integer check (base_fee_piasters is null or base_fee_piasters >= 0),
  -- Weight included in the base fee; anything above it is billed per started kg.
  included_grams integer not null default 1000 check (included_grams >= 0),
  extra_per_kg_piasters integer not null default 0 check (extra_per_kg_piasters >= 0),
  -- Optional free-delivery threshold on the goods subtotal.
  free_over_piasters integer check (free_over_piasters is null or free_over_piasters >= 0),
  -- Catches every governorate not listed in another active zone.
  is_fallback boolean not null default false,
  active boolean not null default true,
  sort integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- At most one fallback zone, otherwise "rest of Egypt" is ambiguous. A partial unique
-- index on the flag itself: every row it covers has is_fallback = true, so it admits
-- exactly one.
create unique index if not exists delivery_zones_single_fallback
  on public.delivery_zones (is_fallback) where is_fallback;

create index if not exists delivery_zones_active_sort_idx
  on public.delivery_zones (active, sort);

drop trigger if exists delivery_zones_touch_updated_at on public.delivery_zones;
create trigger delivery_zones_touch_updated_at
  before update on public.delivery_zones
  for each row execute function public.touch_updated_at();

alter table public.delivery_zones enable row level security;

-- Prices are shown to the customer, so active zones are public read.
drop policy if exists delivery_zones_public_read on public.delivery_zones;
create policy delivery_zones_public_read on public.delivery_zones
  for select to anon, authenticated using (active = true);

drop policy if exists delivery_zones_admin_write on public.delivery_zones;
create policy delivery_zones_admin_write on public.delivery_zones
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

grant select on public.delivery_zones to anon, authenticated;
grant select, insert, update, delete on public.delivery_zones to authenticated;

/* ------------------------------------------------------- the quote itself */

-- One place decides what delivery costs for a governorate at a weight. Both the
-- storefront preview and create_cod_order call this, so the number the customer sees
-- and the number the order is written with can never drift apart.
--
-- Returns configured = false when no active zone covers the governorate, or when the
-- covering zone has no base fee yet. The caller must then say "to be confirmed"
-- rather than charging zero.
create or replace function public.quote_delivery(
  p_governorate text,
  p_weight_grams integer,
  p_subtotal_piasters integer
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  zone_row public.delivery_zones;
  weight integer := greatest(coalesce(p_weight_grams, 0), 0);
  billable_kg integer := 0;
  extra integer := 0;
  fee integer;
begin
  if p_governorate is null or length(trim(p_governorate)) = 0 then
    return jsonb_build_object('configured', false, 'feePiasters', 0);
  end if;

  select * into zone_row
    from public.delivery_zones z
   where z.active
     and not z.is_fallback
     and p_governorate = any (z.governorates)
   order by z.sort, z.name_ar
   limit 1;

  if not found then
    select * into zone_row
      from public.delivery_zones z
     where z.active and z.is_fallback
     limit 1;
  end if;

  if not found or zone_row.base_fee_piasters is null then
    return jsonb_build_object(
      'configured', false,
      'feePiasters', 0,
      'zoneId', case when zone_row.id is null then null else zone_row.id end,
      'zoneName', zone_row.name_ar,
      'weightGrams', weight
    );
  end if;

  if zone_row.free_over_piasters is not null
     and coalesce(p_subtotal_piasters, 0) >= zone_row.free_over_piasters then
    return jsonb_build_object(
      'configured', true,
      'feePiasters', 0,
      'freeApplied', true,
      'zoneId', zone_row.id,
      'zoneName', zone_row.name_ar,
      'weightGrams', weight,
      'baseFeePiasters', zone_row.base_fee_piasters
    );
  end if;

  -- Every started kilogram above the included weight is billed in full.
  billable_kg := ceil(greatest(weight - zone_row.included_grams, 0) / 1000.0)::integer;
  extra := billable_kg * zone_row.extra_per_kg_piasters;
  fee := zone_row.base_fee_piasters + extra;

  return jsonb_build_object(
    'configured', true,
    'feePiasters', fee,
    'freeApplied', false,
    'zoneId', zone_row.id,
    'zoneName', zone_row.name_ar,
    'weightGrams', weight,
    'includedGrams', zone_row.included_grams,
    'billableKg', billable_kg,
    'baseFeePiasters', zone_row.base_fee_piasters,
    'extraPiasters', extra
  );
end;
$$;

revoke all on function public.quote_delivery(text, integer, integer) from public;
grant execute on function public.quote_delivery(text, integer, integer) to anon, authenticated, service_role;

/* ------------------------------------------- a starting grouping, no prices */

-- Geography only. Every fee is NULL on purpose: the owner sets the money from
-- /admin/delivery. The admin is free to delete, merge or re-split these.
insert into public.delivery_zones (name_ar, governorates, sort)
select v.name_ar, v.governorates, v.sort
from (values
  ('القاهرة الكبرى', array['القاهرة','الجيزة','القليوبية']::text[], 10),
  ('الإسكندرية والساحل', array['الإسكندرية','البحيرة','مطروح']::text[], 20),
  ('الدلتا والقناة', array['الدقهلية','الشرقية','المنوفية','الغربية','كفر الشيخ','دمياط','بورسعيد','الإسماعيلية','السويس']::text[], 30),
  ('الصعيد', array['الفيوم','بني سويف','المنيا','أسيوط','سوهاج','قنا','الأقصر','أسوان']::text[], 40),
  ('سيناء والبحر الأحمر', array['شمال سيناء','جنوب سيناء','البحر الأحمر']::text[], 50),
  ('الوادي الجديد', array['الوادي الجديد']::text[], 60)
) as v(name_ar, governorates, sort)
where not exists (select 1 from public.delivery_zones);

insert into public.delivery_zones (name_ar, governorates, is_fallback, sort)
select 'باقي المحافظات', '{}'::text[], true, 999
where not exists (select 1 from public.delivery_zones where is_fallback);

/* ------------------------------------------------- orders: owner + weight */

alter table public.orders
  add column if not exists customer_id uuid references auth.users(id) on delete set null,
  add column if not exists delivery_zone_id uuid references public.delivery_zones(id) on delete set null,
  add column if not exists delivery_weight_grams integer,
  -- True when at least one line has no weight set, so the surcharge was not applied.
  add column if not exists delivery_weight_incomplete boolean not null default false;

create index if not exists orders_customer_idx on public.orders (customer_id, created_at desc);

-- A customer reads only his own orders. The admin policies from 0002 still apply.
drop policy if exists orders_customer_read on public.orders;
create policy orders_customer_read on public.orders
  for select to authenticated using (customer_id = auth.uid());

drop policy if exists order_items_customer_read on public.order_items;
create policy order_items_customer_read on public.order_items
  for select to authenticated using (
    exists (
      select 1 from public.orders o
       where o.id = order_items.order_id and o.customer_id = auth.uid()
    )
  );

-- order_events is deliberately NOT opened to customers: its `note` column carries
-- internal staff remarks. The account page derives its timeline from the status.

/* ------------------------------------- admin override of a single order fee */

-- "The admin controls everything": when a zone price is wrong for one order, the
-- admin sets the fee on that order and the total is recomputed from it.
create or replace function public.admin_set_delivery_fee(
  p_code text,
  p_fee_piasters integer
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  current_order public.orders;
begin
  if not public.is_admin() then
    return jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;

  if p_fee_piasters is null or p_fee_piasters < 0 then
    return jsonb_build_object('ok', false, 'error', 'invalid_input');
  end if;

  select * into current_order from public.orders where code = p_code for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;

  update public.orders
     set delivery_fee_piasters = p_fee_piasters,
         delivery_fee_configured = true,
         total_piasters = subtotal_piasters + p_fee_piasters,
         updated_at = now()
   where id = current_order.id
   returning * into current_order;

  return jsonb_build_object(
    'ok', true,
    'deliveryFeePiasters', current_order.delivery_fee_piasters,
    'totalPiasters', current_order.total_piasters
  );
end;
$$;

revoke all on function public.admin_set_delivery_fee(text, integer) from public, anon;
grant execute on function public.admin_set_delivery_fee(text, integer) to authenticated;

/* -------------------------------- create_cod_order, now zone + weight aware */

-- The 7-argument version from 0004 is replaced: the order now records its owner and
-- its weight, so the signature changes.
drop function if exists public.create_cod_order(text, text, uuid, jsonb, jsonb, jsonb, text);

create or replace function public.create_cod_order(
  p_code text,
  p_public_token text,
  p_idempotency_key uuid,
  p_customer jsonb,
  p_items jsonb,
  p_utm jsonb default '{}'::jsonb,
  p_ip_hash text default null,
  p_customer_id uuid default null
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
  deposit_percent numeric := 0;
  current_item jsonb;
  product_row record;
  line_total integer;
  subtotal integer := 0;
  line_items jsonb := '[]'::jsonb;
  new_order public.orders;
  current_qty integer;
  total_weight integer := 0;
  weight_incomplete boolean := false;
  quote jsonb;
  delivery_fee integer := 0;
  delivery_fee_configured boolean := false;
  zone_id uuid;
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

  select * into existing_order from public.orders
   where idempotency_key = p_idempotency_key::text;
  if found then
    return jsonb_build_object(
      'ok', true, 'created', false, 'code', existing_order.code,
      'token', existing_order.public_token, 'status', existing_order.status,
      'subtotalPiasters', existing_order.subtotal_piasters,
      'deliveryFeePiasters', existing_order.delivery_fee_piasters,
      'deliveryFeeConfigured', existing_order.delivery_fee_configured,
      'deliveryWeightGrams', existing_order.delivery_weight_grams,
      'deliveryWeightIncomplete', existing_order.delivery_weight_incomplete,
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
          'lineTotalPiasters', oi.line_total_piasters,
          'weightGrams', nullif(oi.variant->>'weight_grams', '')::integer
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
    select p.id as product_id, p.slug, p.name_ar, p.retail_price_piasters, p.weight_grams,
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

    -- Weight drives the delivery surcharge. A line with no weight cannot be billed
    -- for, so the order is flagged and only the base fee applies.
    if product_row.weight_grams is null then
      weight_incomplete := true;
    else
      total_weight := total_weight + product_row.weight_grams * current_qty;
    end if;

    line_items := line_items || jsonb_build_array(jsonb_build_object(
      'productId', product_row.product_id,
      'variantId', product_row.variant_id,
      'slug', product_row.slug,
      'name', product_row.name_ar,
      'size', current_item->>'size',
      'color', current_item->>'color',
      'qty', current_qty,
      'unitPricePiasters', product_row.retail_price_piasters,
      'lineTotalPiasters', line_total,
      'weightGrams', product_row.weight_grams
    ));

    update public.product_variants
       set stock = stock - current_qty
     where id = product_row.variant_id;
  end loop;

  -- The one authoritative price for this order's delivery.
  quote := public.quote_delivery(
    p_customer->>'governorate',
    total_weight,
    subtotal
  );
  delivery_fee_configured := coalesce((quote->>'configured')::boolean, false);
  delivery_fee := coalesce((quote->>'feePiasters')::integer, 0);
  zone_id := nullif(quote->>'zoneId', '')::uuid;

  insert into public.orders (
    code, public_token, status, customer_name, phone, governorate, address,
    city_area, building_apartment, landmark, notes, subtotal_piasters,
    deposit_piasters, total_piasters, delivery_fee_piasters, delivery_fee_configured,
    delivery_zone_id, delivery_weight_grams, delivery_weight_incomplete,
    payment_mode, idempotency_key, requires_manual_quote, expires_at, utm, ip_hash,
    customer_id
  ) values (
    p_code, p_public_token, 'submitted', p_customer->>'name', p_customer->>'phone',
    p_customer->>'governorate', p_customer->>'street_address',
    p_customer->>'city_area', p_customer->>'building_apartment',
    nullif(p_customer->>'landmark', ''), nullif(p_customer->>'notes', ''),
    subtotal, 0, subtotal + delivery_fee, delivery_fee, delivery_fee_configured,
    zone_id, total_weight, weight_incomplete,
    coalesce(payment_mode_config, 'cod'), p_idempotency_key::text, false, null,
    coalesce(p_utm, '{}'::jsonb), p_ip_hash,
    p_customer_id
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
         jsonb_build_object(
           'variant_id', item->>'variantId',
           'size', item->>'size',
           'color', item->>'color',
           'weight_grams', item->>'weightGrams'
         ),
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
    'deliveryZoneName', quote->>'zoneName',
    'deliveryWeightGrams', new_order.delivery_weight_grams,
    'deliveryWeightIncomplete', new_order.delivery_weight_incomplete,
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

revoke all on function public.create_cod_order(text, text, uuid, jsonb, jsonb, jsonb, text, uuid) from public;
grant execute on function public.create_cod_order(text, text, uuid, jsonb, jsonb, jsonb, text, uuid) to service_role;

comment on table public.delivery_zones is
  'Admin-defined delivery pricing: a group of governorates plus a base fee and an optional per-kg surcharge. NULL base fee = not priced yet.';
comment on column public.orders.customer_id is
  'The signed-in customer who placed the order. NULL for legacy/guest orders.';
