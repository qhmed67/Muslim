-- Bundles: one offer that spans two different products.
--
-- product_offers binds an offer to a single product. A combo ("hoodie + tee for X")
-- only makes sense when both are in the basket, so it gets its own table instead of
-- overloading the single-product one.

create table if not exists public.product_bundles (
  id uuid primary key default gen_random_uuid(),
  title_ar text not null default '' check (length(title_ar) <= 80),
  -- What the customer pays for one of each member product.
  price_piasters integer not null check (price_piasters > 0),
  ends_at timestamptz,
  active boolean not null default true,
  sort integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.product_bundle_items (
  bundle_id uuid not null references public.product_bundles(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  primary key (bundle_id, product_id)
);

create index if not exists product_bundle_items_product_idx
  on public.product_bundle_items (product_id);

alter table public.product_bundles enable row level security;
alter table public.product_bundle_items enable row level security;

drop policy if exists product_bundles_public_read on public.product_bundles;
create policy product_bundles_public_read on public.product_bundles
  for select to anon, authenticated using (true);
drop policy if exists product_bundles_admin_write on public.product_bundles;
create policy product_bundles_admin_write on public.product_bundles
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists product_bundle_items_public_read on public.product_bundle_items;
create policy product_bundle_items_public_read on public.product_bundle_items
  for select to anon, authenticated using (true);
drop policy if exists product_bundle_items_admin_write on public.product_bundle_items;
create policy product_bundle_items_admin_write on public.product_bundle_items
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

grant select on public.product_bundles, public.product_bundle_items to anon, authenticated;
grant insert, update, delete on public.product_bundles, public.product_bundle_items
  to authenticated;

-- The live bundle a product belongs to, if any. Cheapest per member wins when a
-- product sits in more than one live bundle.
create or replace function public.live_bundle(p_product_id uuid)
returns public.product_bundles language sql stable as $$
  select b.* from public.product_bundles b
    join public.product_bundle_items i on i.bundle_id = b.id
   where i.product_id = p_product_id
     and b.active
     and (b.ends_at is null or b.ends_at > now())
   order by b.price_piasters asc, b.created_at desc
   limit 1
$$;

-- ---------------------------------------------------------------------------
-- Checkout honours bundles (two products bought together)
-- ---------------------------------------------------------------------------
-- A bundle applies only when the basket holds at least one of every member, so the
-- discount cannot be claimed by buying one half of the pair.
--
-- The regular price of each member stays on its own line, and the difference between
-- that and the bundle price is added as one negative line. The customer sees what
-- each item costs and what the combo saved, and the subtotal is the bundle total.

create or replace function public.bundle_discount(p_items jsonb)
returns table (bundle_id uuid, title_ar text, amount integer) language plpgsql stable as $$
declare
  b public.product_bundles;
  member record;
  regular_total integer;
  sets integer;
begin
  for b in
    select * from public.product_bundles pb
     where pb.active and (pb.ends_at is null or pb.ends_at > now())
  loop
    -- Lowest quantity across the members: that is how many complete sets are bought.
    sets := 9999;
    regular_total := 0;
    for member in
      select p.id, p.slug, i.product_id
        from public.product_bundle_items i
        join public.products p on p.id = i.product_id and p.active
       where i.bundle_id = b.id
    loop
      sets := least(sets, coalesce((
        select sum((item->>'qty')::integer)
          from jsonb_array_elements(p_items) item
         where item->>'slug' = member.slug
      ), 0));
      regular_total := regular_total + coalesce(
        (select public.effective_price(p) from public.products p where p.id = member.product_id), 0);
    end loop;

    if sets is null or sets < 1 or regular_total <= b.price_piasters then
      continue;
    end if;

    bundle_id := b.id;
    title_ar := b.title_ar;
    amount := (regular_total - b.price_piasters) * sets;
    return next;
  end loop;
end
$$;


