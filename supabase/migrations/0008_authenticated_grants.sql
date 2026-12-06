-- The admin console signs in with a Supabase Auth JWT, so it reads and writes as
-- the `authenticated` role. Those tables only ever granted TRUNCATE/REFERENCES/
-- TRIGGER, so every admin read and every status update answered 403. RLS policies
-- (is_admin()) still decide which rows are visible; these grants let the role
-- reach the tables at all.
grant select, insert, update, delete on public.orders to authenticated;
grant select, insert, update, delete on public.order_items to authenticated;
grant select, insert, update, delete on public.order_events to authenticated;
grant select, update on public.payment_proofs to authenticated;
grant select on public.admins to authenticated;
grant select on public.telegram_staff to authenticated;
grant select, insert, update, delete on public.rate_limits to authenticated;
