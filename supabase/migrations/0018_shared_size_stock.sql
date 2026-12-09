-- Stock belongs to a size, not to a colour.
--
-- A hoodie can be listed with more than one colour, but that describes the
-- garment, not another pile of stock. Every colour row of one size therefore
-- mirrors the same stock/status: whichever row is written (admin or checkout),
-- the siblings follow. sync_variant_stock_status still turns a status into the
-- matching count, so this only has to copy the pair.

create or replace function public.propagate_size_stock()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Depth 2 is the sibling update below; it must not fan out again.
  if pg_trigger_depth() > 1 then
    return null;
  end if;

  update public.product_variants
     set stock = new.stock,
         stock_status = new.stock_status
   where product_id = new.product_id
     and size = new.size
     and id <> new.id;

  return null;
end;
$$;

revoke all on function public.propagate_size_stock() from public;

drop trigger if exists product_variants_size_stock on public.product_variants;
create trigger product_variants_size_stock
  after update on public.product_variants
  for each row execute function public.propagate_size_stock();
