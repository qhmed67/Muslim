-- Single-product offers count across sizes and colours.
--
-- 0014 priced an offer per basket line, so "buy 3 for 900" only applied to
-- three units of one size+colour. This redefinition prices lines at the
-- effective price, then groups each product's total quantity: complete
-- groups are charged at the offer price (spread over the lines that formed
-- them) and leftovers stay at the regular price. Bundle pricing from 0017
-- then runs on the charged units, exactly as before.
--
-- Example: 400 EGP jacket, offer 3 for 900. M+L+XL costs 900; four units in
-- any mix cost 900 + 400.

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
  bundle_row public.product_bundles;
  member record;
  bundle_sets integer;
  bundle_regular integer;
  member_qty integer;
  member_unit integer;
  bundle_savings integer := 0;
  offer_product record;
  offer_line record;
  offer_total_qty integer;
  offer_unit integer;
  offer_groups integer;
  offer_grouped_remaining integer;
  offer_grouped_total integer;
  offer_allocated integer;
  offer_gq integer;
  offer_amount integer;
  adjusted_items jsonb := '[]'::jsonb;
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

    -- Lines start at the effective price. Single-product offers are applied
    -- after the loop, grouped by product across sizes and colours.
    unit_price := public.effective_price(product_row);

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

  -- Single-product offers ("buy 3 of this hoodie for 900") count every size
  -- and colour of the product together, not one basket line. Complete groups
  -- are charged at the offer price; the grouped amount is spread over the
  -- lines that formed them so the bundle step below sees the charged units
  -- and can never push a set below its bundle price.
  adjusted_items := '[]'::jsonb;
  for offer_product in
    select product_id from (
      select (value->>'productId')::uuid as product_id, min(ordinality) as first_ord
        from jsonb_array_elements(line_items) with ordinality as t(value, ordinality)
       group by 1
    ) grouped
     order by first_ord
  loop
    select coalesce(sum((line->>'qty')::integer), 0),
           coalesce(min((line->>'unitPricePiasters')::integer), 0)
      into offer_total_qty, offer_unit
      from jsonb_array_elements(line_items) line
     where (line->>'productId')::uuid = offer_product.product_id;

    offer_row := null;
    if offer_total_qty > 0 and offer_unit > 0 then
      select o.* into offer_row
        from public.product_offers o
       where o.product_id = offer_product.product_id
         and o.active
         and (o.ends_at is null or o.ends_at > now())
         and o.qty <= offer_total_qty
         and o.qty * offer_unit > o.price_piasters
       order by (floor(offer_total_qty / o.qty) * (o.qty * offer_unit - o.price_piasters)) desc,
                (o.price_piasters::numeric / o.qty) asc
       limit 1;
    end if;

    if offer_row.id is not null then
      offer_groups := offer_total_qty / offer_row.qty;
      offer_grouped_remaining := offer_groups * offer_row.qty;
      offer_grouped_total := offer_groups * offer_row.price_piasters;
    else
      offer_grouped_remaining := 0;
      offer_grouped_total := 0;
    end if;
    offer_allocated := 0;

    for offer_line in
      select value as item, ordinality as ord
        from jsonb_array_elements(line_items) with ordinality as t(value, ordinality)
       where (value->>'productId')::uuid = offer_product.product_id
       order by ord
    loop
      current_qty := (offer_line.item->>'qty')::integer;
      unit_price := (offer_line.item->>'unitPricePiasters')::integer;

      if offer_grouped_remaining > 0 then
        offer_gq := least(current_qty, offer_grouped_remaining);
        if offer_gq = offer_grouped_remaining then
          offer_amount := offer_grouped_total - offer_allocated;
        else
          offer_amount := floor(offer_row.price_piasters::numeric * offer_gq / offer_row.qty)::integer;
        end if;
        offer_allocated := offer_allocated + offer_amount;
        offer_grouped_remaining := offer_grouped_remaining - offer_gq;
        line_total := (current_qty - offer_gq) * unit_price + offer_amount;
      else
        line_total := current_qty * unit_price;
      end if;

      adjusted_items := adjusted_items || jsonb_build_array(
        offer_line.item || jsonb_build_object(
          'unitPricePiasters', case when current_qty > 0 then floor(line_total::numeric / current_qty)::integer else unit_price end,
          'lineTotalPiasters', line_total
        ));
    end loop;
  end loop;

  if adjusted_items <> '[]'::jsonb then
    line_items := adjusted_items;
    select coalesce(sum((line->>'lineTotalPiasters')::integer), 0) into subtotal
      from jsonb_array_elements(line_items) line;
  end if;

  -- Multi-product offers ("suit = hoodie + pants for 400"). Each live bundle
  -- charges its own price for every complete set in the basket. The regular price
  -- of a set uses the *lowest* unit price charged for each member, so the result
  -- can never fall below the bundle price even when a line also had an offer.
  for bundle_row in
    select * from public.product_bundles b
     where b.active and (b.ends_at is null or b.ends_at > now())
  loop
    bundle_sets := null;
    bundle_regular := 0;
    for member in
      select product_id from public.product_bundle_items where bundle_id = bundle_row.id
    loop
      select coalesce(sum((line->>'qty')::integer), 0),
             coalesce(min((line->>'unitPricePiasters')::integer), 0)
        into member_qty, member_unit
        from jsonb_array_elements(line_items) line
       where (line->>'productId')::uuid = member.product_id;

      if member_qty = 0 then
        bundle_sets := 0;
        exit;
      end if;
      bundle_sets := least(coalesce(bundle_sets, member_qty), member_qty);
      bundle_regular := bundle_regular + member_unit;
    end loop;

    if coalesce(bundle_sets, 0) > 0 and bundle_regular > bundle_row.price_piasters then
      bundle_savings := bundle_savings + (bundle_regular - bundle_row.price_piasters) * bundle_sets;
    end if;
  end loop;

  subtotal := greatest(subtotal - bundle_savings, 0);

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

-- The order write path stays service-role only (the Edge Function is the caller).
revoke all on function public.create_cod_order(text, text, uuid, jsonb, jsonb, jsonb, text, uuid) from public, anon, authenticated;
grant execute on function public.create_cod_order(text, text, uuid, jsonb, jsonb, jsonb, text, uuid) to service_role;
