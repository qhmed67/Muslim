-- The catalog tables only ever had SELECT policies. Grants (0006/0008) let a role reach a
-- table, but with RLS enabled and no INSERT/UPDATE/DELETE policy every admin write was
-- filtered to zero rows - which Supabase reports as success. The dashboard needs real
-- management, so admins (public.is_admin()) get full write access here.

create policy categories_admin_write on public.categories
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy products_admin_write on public.products
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy product_variants_admin_write on public.product_variants
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- The owner's rule: a product always belongs to a category. 0001 declared the FK as
-- ON DELETE SET NULL, which quietly orphans products. Restrict it instead, so the
-- database refuses the delete and the console explains why.
alter table public.products
  drop constraint if exists products_category_id_fkey;

alter table public.products
  add constraint products_category_id_fkey
  foreign key (category_id) references public.categories(id) on delete restrict;

-- Entry point for the category screen. Counts the products first and refuses to
-- empty a category that still holds any, so no path through the UI can orphan a
-- product. Mirrors admin_set_order_status (0003): is_admin() checked in the function,
-- because the caller needs the product count, not a bare RLS rejection.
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
  used int;
  moved int;
begin
  if not public.is_admin() then
    return jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;

  if p_category_id is null then
    return jsonb_build_object('ok', false, 'error', 'invalid_input');
  end if;

  select count(*)::int into used
    from public.products
   where category_id = p_category_id;

  if used > 0 then
    if p_move_to is null or p_move_to = p_category_id then
      -- Nothing to move them to: report the blocker with the count for the message.
      return jsonb_build_object(
        'ok', false, 'error', 'category_not_empty', 'product_count', used
      );
    end if;

    if not exists (select 1 from public.categories where id = p_move_to) then
      return jsonb_build_object('ok', false, 'error', 'target_missing');
    end if;

    update public.products
       set category_id = p_move_to
     where category_id = p_category_id;
    GET DIAGNOSTICS moved = ROW_COUNT;
  end if;

  delete from public.categories where id = p_category_id;
  return jsonb_build_object('ok', true, 'moved', coalesce(moved, 0));
end;
$$;

revoke all on function public.admin_delete_category(uuid, uuid) from public;
grant execute on function public.admin_delete_category(uuid, uuid) to authenticated;
