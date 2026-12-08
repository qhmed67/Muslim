-- 0012: product weight (grams, for shipping) + admin write access to app_config.
--
-- weight_grams is nullable: existing products keep NULL until the admin fills it in;
-- the storefront simply hides the weight line when it is missing. A CHECK keeps
-- nonsense weights (0 / negative) out while still allowing "not set yet".

alter table public.products
  add column if not exists weight_grams integer;

alter table public.products
  drop constraint if exists products_weight_grams_positive;
alter table public.products
  add constraint products_weight_grams_positive
  check (weight_grams is null or weight_grams > 0);

-- Delivery fees live in app_config.delivery_fees_egp (0004) and are already
-- public-read. Admins manage them from /admin, so they need a write policy
-- scoped to the same public.is_admin() gate the catalog writes use (0009).
drop policy if exists app_config_admin_write on public.app_config;
create policy app_config_admin_write on public.app_config
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

comment on column public.products.weight_grams is 'Shipping weight in grams; null = not set yet.';
