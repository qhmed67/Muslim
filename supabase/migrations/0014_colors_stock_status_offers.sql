-- 0014: colour choices, stock status, per-product shipping and sale, and offers.
--
-- Pieces the owner asked for, each kept as small as the question behind it:
--   * a colour is now data (name + hex), so the admin can add one with a picker
--   * a variant carries availability, not a count the customer reads
--   * a product can be excluded from shipping and carry its own sale price
--   * an offer is a quantity + price on one product, with an optional deadline

-- ---------------------------------------------------------------------------
-- Colours
-- ---------------------------------------------------------------------------
-- The catalog used to know six hard-coded garment colours in TypeScript. A row here
-- lets the owner pick any colour, and the storefront reads the same list.
create table if not exists public.product_colors (
  id uuid primary key default gen_random_uuid(),
  key text not null unique check (key ~ '^[a-z0-9-]{1,40}$'),
  name_ar text not null check (length(name_ar) between 1 and 40),
  hex text not null check (hex ~ '^#[0-9A-Fa-f]{6}$'),
  sort integer not null default 0,
  created_at timestamptz not null default now()
);

alter table public.product_colors enable row level security;
drop policy if exists product_colors_public_read on public.product_colors;
create policy product_colors_public_read on public.product_colors
  for select to anon, authenticated using (true);
drop policy if exists product_colors_admin_write on public.product_colors;
create policy product_colors_admin_write on public.product_colors
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());
grant select on public.product_colors to anon, authenticated;
grant insert, update, delete on public.product_colors to authenticated;

-- Seed the six the site already shipped with, so existing products keep their names.
insert into public.product_colors (key, name_ar, hex, sort) values
  ('sand',      'رملي',     '#D9C9A8', 10),
  ('olive',     'زيتي',     '#5B6341', 20),
  ('black',     'أسود',     '#1A1A1A', 30),
  ('rust',      'صدئي',     '#A0522D', 40),
  ('off-white', 'أوف وايت', '#F4F0E8', 50),
  ('orange',    'برتقالي',  '#FB5B03', 60)
on conflict (key) do nothing;

-- ---------------------------------------------------------------------------
-- Stock status
-- ---------------------------------------------------------------------------
-- The shop no longer shows a count. A variant is available, limited, or not
-- available; `stock` stays as the count the checkout decrements, so nothing that
-- already works changes.
create or replace function public.stock_status_of(p_stock integer)
returns text language sql immutable as $$
  select case
    when coalesce(p_stock, 0) <= 0 then 'out'
    when p_stock <= 3 then 'limited'
    else 'available'
  end
$$;

alter table public.product_variants
  add column if not exists stock_status text
    check (stock_status in ('available', 'limited', 'out'));

-- Backfill from the counts that exist today, and keep the two in step from now on
-- with a trigger: whoever writes one, the other follows.
update public.product_variants
   set stock_status = public.stock_status_of(stock)
 where stock_status is null;

-- Whoever writes the status, the count follows; whoever writes the count, the status
-- follows. `stock` only ever needs to be a number big enough to satisfy an order, so
-- 'available' means "plenty" and 'limited' means "under 4".
create or replace function public.sync_variant_stock_status()
returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    new.stock_status := public.stock_status_of(new.stock);
    return new;
  end if;

  if new.stock_status is distinct from old.stock_status then
    if new.stock_status = 'out' then
      new.stock := 0;
    elsif new.stock_status = 'limited' then
      new.stock := 3;
    else
      new.stock := greatest(coalesce(new.stock, 0), 10);
    end if;
  else
    new.stock_status := public.stock_status_of(new.stock);
  end if;
  return new;
end $$;

drop trigger if exists product_variants_stock_status on public.product_variants;
create trigger product_variants_stock_status
  before insert or update on public.product_variants
  for each row execute function public.sync_variant_stock_status();

-- Figuring out whether a product is orderable asks the status, not the count.
comment on column public.product_variants.stock_status is
  'available | limited | out. Kept in step with stock by product_variants_stock_status.';

-- ---------------------------------------------------------------------------
-- Per-product shipping and sale
-- ---------------------------------------------------------------------------
alter table public.products
  add column if not exists free_shipping boolean not null default false,
  add column if not exists sale_price_piasters integer
    check (sale_price_piasters is null or sale_price_piasters >= 0),
  add column if not exists sale_ends_at timestamptz;

-- A sale price above the normal price is not a sale; refuse it rather than show a
-- product whose "discount" costs more.
alter table public.products drop constraint if exists products_sale_price_sane;
alter table public.products add constraint products_sale_price_sane check (
  sale_price_piasters is null
  or retail_price_piasters is null
  or (sale_price_piasters < retail_price_piasters and sale_price_piasters > 0)
);

-- The price a customer pays today: the sale price while the sale runs, else retail.
create or replace function public.effective_price(p_products public.products)
returns integer language sql stable as $$
  select case
    when p_products.sale_price_piasters is not null
     and (p_products.sale_ends_at is null or p_products.sale_ends_at > now())
    then p_products.sale_price_piasters
    else p_products.retail_price_piasters
  end
$$;

-- ---------------------------------------------------------------------------
-- Offers
-- ---------------------------------------------------------------------------
-- 'Buy this many of this product for this price.' Quantity is 1 or more, so a
-- single-item half-price offer is just quantity 1. Ends either at a date or never.
create table if not exists public.product_offers (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  title_ar text not null default '' check (length(title_ar) <= 80),
  qty integer not null default 1 check (qty between 1 and 99),
  price_piasters integer not null check (price_piasters > 0),
  ends_at timestamptz,
  active boolean not null default true,
  sort integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists product_offers_product_idx on public.product_offers (product_id);

alter table public.product_offers enable row level security;
drop policy if exists product_offers_public_read on public.product_offers;
create policy product_offers_public_read on public.product_offers
  for select to anon, authenticated using (true);
drop policy if exists product_offers_admin_write on public.product_offers;
create policy product_offers_admin_write on public.product_offers
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());
grant select on public.product_offers to anon, authenticated;
grant insert, update, delete on public.product_offers to authenticated;

-- The offer a customer should see right now for a product: the cheapest live one.
create or replace function public.live_offer(p_product_id uuid)
returns public.product_offers language sql stable as $$
  select o.* from public.product_offers o
   where o.product_id = p_product_id
     and o.active
     and (o.ends_at is null or o.ends_at > now())
   order by (o.price_piasters::numeric / o.qty) asc, o.qty asc
   limit 1
$$;

-- ---------------------------------------------------------------------------
-- Checkout honours the sale price, the offer and the free-shipping flag
-- ---------------------------------------------------------------------------
-- The pricing rules above are only real if the order charges by them. This is the
-- 0013 body with three changes: a line is priced by the offer (or the sale price) in
-- force at checkout, a free-shipping product adds no weight, and when every line
-- ships free the delivery fee is zero.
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
  product_row public.products;
  variant_stock integer;
  variant_id uuid;
  offer_row public.product_offers;
  unit_price integer;
  current_qty integer;
  line_total integer;
  subtotal integer := 0;
  line_items jsonb := '[]'::jsonb;
  new_order public.orders;
  total_weight integer := 0;
  weight_incomplete boolean := false;
  shippable_items integer := 0;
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
    select * into product_row
      from public.products p
     where p.slug = current_item->>'slug' and p.active;

    select v.id, v.stock into variant_id, variant_stock
      from public.product_variants v
     where v.product_id = product_row.id
       and v.size = current_item->>'size'
       and v.color = current_item->>'color';

    if product_row.id is null or variant_id is null then
      raise exception using errcode = 'P0001', message = 'variant_unavailable',
        detail = jsonb_build_object('slug', current_item->>'slug',
          'size', current_item->>'size', 'color', current_item->>'color', 'available', 0)::text;
    end if;

    current_qty := (current_item->>'qty')::integer;
    if current_qty > variant_stock then
      raise exception using errcode = 'P0001', message = 'insufficient_stock',
        detail = jsonb_build_object('slug', product_row.slug,
          'name', product_row.name_ar, 'size', current_item->>'size',
          'color', current_item->>'color', 'available', variant_stock)::text;
    end if;

    -- Price per unit: a live offer that this line's quantity reaches wins, because it
    -- only applies when the customer is actually buying that many. Otherwise the
    -- product's sale price, otherwise its retail price.
    offer_row := null;
    select o.* into offer_row
      from public.product_offers o
     where o.product_id = product_row.id
       and o.active
       and (o.ends_at is null or o.ends_at > now())
       and o.qty <= current_qty
     order by (o.price_piasters::numeric / o.qty) asc, o.qty desc
     limit 1;

    if offer_row.id is not null then
      unit_price := floor(offer_row.price_piasters::numeric / current_qty)::integer;
    else
      unit_price := public.effective_price(product_row);
    end if;

    if unit_price is null or unit_price <= 0 then
      raise exception using errcode = 'P0001', message = 'price_unavailable',
        detail = jsonb_build_object('slug', product_row.slug)::text;
    end if;

    line_total := current_qty * unit_price;
    subtotal := subtotal + line_total;

    -- A free-shipping product carries no weight and no fee, so it must not drag the
    -- rest of the order into an overweight surcharge.
    if not product_row.free_shipping then
      shippable_items := shippable_items + 1;
      if product_row.weight_grams is null then
        weight_incomplete := true;
      else
        total_weight := total_weight + product_row.weight_grams * current_qty;
      end if;
    end if;

    line_items := line_items || jsonb_build_array(jsonb_build_object(
      'productId', product_row.id,
      'variantId', variant_id,
      'slug', product_row.slug,
      'name', product_row.name_ar,
      'size', current_item->>'size',
      'color', current_item->>'color',
      'qty', current_qty,
      'unitPricePiasters', unit_price,
      'lineTotalPiasters', line_total,
      'weightGrams', case when product_row.free_shipping then null else product_row.weight_grams end
    ));

    update public.product_variants
       set stock = stock - current_qty
     where id = variant_id;
  end loop;

  if shippable_items = 0 then
    delivery_fee := 0;
    delivery_fee_configured := true;
    zone_id := null;
    quote := jsonb_build_object('configured', true, 'feePiasters', 0, 'freeShippingItems', true);
  else
    quote := public.quote_delivery(p_customer->>'governorate', total_weight, subtotal);
    delivery_fee_configured := coalesce((quote->>'configured')::boolean, false);
    delivery_fee := coalesce((quote->>'feePiasters')::integer, 0);
    zone_id := nullif(quote->>'zoneId', '')::uuid;
  end if;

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
    'deliveryWeightGrams', new_order.delivery_weight_grams,
    'deliveryWeightIncomplete', new_order.delivery_weight_incomplete,
    'paymentMode', new_order.payment_mode,
    'depositPiasters', new_order.deposit_piasters,
    'expiresAt', new_order.expires_at,
    'totalPiasters', new_order.total_piasters,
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
      from public.order_items oi where oi.order_id = new_order.id
    ), '[]'::jsonb)
  );
end;
$$;

revoke all on function public.create_cod_order(text, text, uuid, jsonb, jsonb, jsonb, text, uuid) from public;
grant execute on function public.create_cod_order(text, text, uuid, jsonb, jsonb, jsonb, text, uuid) to anon, authenticated, service_role;

