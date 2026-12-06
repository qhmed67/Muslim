-- Public read grants for the storefront. RLS policies alone do NOT grant table
-- access: anon/authenticated still need table-level GRANTs or REST answers 401.
-- Policies in 0001_* / 0004_* then restrict which rows each role can see.
grant select on public.categories to anon, authenticated;
grant select on public.products to anon, authenticated;
grant select on public.price_tiers to anon, authenticated;
grant select on public.portfolio_items to anon, authenticated;
grant select on public.app_config to anon, authenticated;
grant select on public.product_variants to anon, authenticated;
