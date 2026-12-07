-- The owner's rule: a product MUST belong to a category, and a category holds products.
-- 0001 left products.category_id nullable and the FK was ON DELETE SET NULL, so nothing
-- stopped either side from breaking. The admin UI calls admin_delete_category() to get a
-- friendly error (and to move products first), so that function is defined here.

-- No products are unassigned today, so the NOT NULL can be enforced outright.
update public.products set category_id = (select id from public.categories order by sort, slug limit 1)
  where category_id is null;
alter table public.products alter column category_id set not null;

-- ON DELETE RESTRICT: a category that still holds products cannot be deleted.
alter table public.products drop constraint if exists products_category_id_fkey;
alter table public.products
  add constraint products_category_id_fkey
  foreign key (category_id) references public.categories (id) on delete restrict;

create or replace function public.admin_delete_category(
  p_category_id uuid,
  p_move_to uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count integer;
begin
  if not public.is_admin() then
    raise exception 'not_admin' using errcode = '42501';
  end if;

  select count(*) into v_count from public.products where category_id = p_category_id;

  if v_count > 0 then
    if p_move_to is null then
      return jsonb_build_object('ok', false, 'error', 'category_not_empty', 'product_count', v_count);
    end if;
    if p_move_to = p_category_id then
      return jsonb_build_object('ok', false, 'error', 'same_category', 'product_count', v_count);
    end if;
    if not exists (select 1 from public.categories where id = p_move_to) then
      return jsonb_build_object('ok', false, 'error', 'target_missing', 'product_count', v_count);
    end if;
    update public.products set category_id = p_move_to where category_id = p_category_id;
  end if;

  delete from public.categories where id = p_category_id;
  return jsonb_build_object('ok', true, 'moved', v_count);
end;
$$;

revoke all on function public.admin_delete_category(uuid, uuid) from public, anon;
grant execute on function public.admin_delete_category(uuid, uuid) to authenticated;
