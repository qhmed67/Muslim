-- TEMPORARY diagnostic - run in the dashboard SQL editor, read the output, then DROP it.
--
-- The account and admin screens read `orders` and `delivery_zones` with the browser's
-- publishable key, so a missing migration and no backend access look identical from the
-- page. This makes the server say which one it is. Not a fix: the error text is raw on
-- purpose. Do not leave it applied.
--
-- Answers: does `orders` carry customer_id / delivery_zone_id / delivery_weight_grams?
--          does `delivery_zones` exist, and does it hold the starting zones?

create or replace function public.diag_0013()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  result jsonb := jsonb_build_object('checkedAt', now());
  cols text[];
begin
  select coalesce(array_agg(column_name::text order by column_name), '{}')
    into cols
    from information_schema.columns
   where table_schema = 'public' and table_name = 'orders';
  result := result || jsonb_build_object('ordersColumns', cols);

  select coalesce(array_agg(column_name::text order by column_name), '{}')
    into cols
    from information_schema.columns
   where table_schema = 'public' and table_name = 'delivery_zones';
  result := result || jsonb_build_object('deliveryZoneColumns', cols);

  begin
    result := result || jsonb_build_object('zoneCount', (select count(*) from public.delivery_zones));
    result := result || jsonb_build_object('zones', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'name', z.name_ar, 'governorates', z.governorates,
        'baseFeePiasters', z.base_fee_piasters, 'fallback', z.is_fallback,
        'active', z.active) order by z.sort), '[]'::jsonb)
        from public.delivery_zones z));
  exception when others then
    result := result || jsonb_build_object('zoneError', sqlerrm);
  end;

  begin
    result := result || jsonb_build_object('ordersWithCustomer', (
      select count(*) from public.orders where customer_id is not null));
  exception when others then
    result := result || jsonb_build_object('customerIdError', sqlerrm);
  end;

  return result;
end;
$$;

grant execute on function public.diag_0013() to anon, authenticated;

-- Read it from a terminal, publishable key only:
--   curl -s https://qgsjcnhakpwbpdevovsa.supabase.co/rest/v1/rpc/diag_0013 \
--     -H "apikey: <publishable-key>" -H "Content-Type: application/json" -d '{}'
--
-- Or paste that URL in the browser with ?apikey=<publishable-key> appended.
-- Then remove it:  drop function if exists public.diag_0013();
