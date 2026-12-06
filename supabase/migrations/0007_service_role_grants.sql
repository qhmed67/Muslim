-- The Edge Functions and admin flows run as service_role. Every table was missing
-- its service_role INSERT/SELECT/UPDATE/DELETE grants, so registrations, orders
-- and status transitions all failed with a permission-denied error. RLS is
-- bypassed for service_role; these grants are what actually allow the writes.
grant select, insert, update, delete on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;

-- Keep future tables covered too.
alter default privileges in schema public grant select, insert, update, delete on tables to service_role;
alter default privileges in schema public grant usage, select on sequences to service_role;
