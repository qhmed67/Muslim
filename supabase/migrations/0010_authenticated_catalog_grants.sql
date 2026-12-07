-- Migration 0008 granted writes on the order tables but not on the catalog. With only
-- SELECT, every admin INSERT/UPDATE/DELETE on categories/products/product_variants was
-- refused with 403 before RLS was even consulted. The admin dashboard manages the
-- catalog, so authenticated needs DML here; the 0009 policies still restrict it to
-- public.is_admin().
grant select, insert, update, delete on public.categories to authenticated;
grant select, insert, update, delete on public.products to authenticated;
grant select, insert, update, delete on public.product_variants to authenticated;
