-- Availability belongs to each colour again.
--
-- 0018 mirrored stock/status across the colours of a size because colours
-- described one garment. The admin now sets availability per colour (with
-- that colour's own photo), so dropping the size-wide mirror is the whole
-- change: the existing per-row status/count trigger from 0014 stays.

drop trigger if exists product_variants_size_stock on public.product_variants;
drop function if exists public.propagate_size_stock();
