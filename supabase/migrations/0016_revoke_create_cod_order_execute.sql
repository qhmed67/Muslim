-- create_cod_order is the order write path: it prices items, reserves stock and
-- stores customer data. 0014 granted it to anon/authenticated, so anyone with the
-- public key could call it through PostgREST and skip the Edge Function's
-- Turnstile, rate limit and input validation. Only the service role may run it.
--
-- The signature changed across 0004, 0013 and 0014, so revoke every overload
-- instead of naming one.

do $$
declare
  fn regprocedure;
begin
  for fn in
    select p.oid::regprocedure
      from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public'
       and p.proname = 'create_cod_order'
  loop
    execute format('revoke all on function %s from public, anon, authenticated', fn);
    execute format('grant execute on function %s to service_role', fn);
  end loop;
end $$;

-- Fail the migration (and roll it back) if the revoke did not take effect.
do $$
declare
  fn record;
begin
  for fn in
    select p.oid::regprocedure as signature,
           has_function_privilege('anon', p.oid, 'execute') as anon_exec,
           has_function_privilege('authenticated', p.oid, 'execute') as auth_exec,
           has_function_privilege('service_role', p.oid, 'execute') as service_exec
      from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public'
       and p.proname = 'create_cod_order'
  loop
    if fn.anon_exec or fn.auth_exec then
      raise exception 'create_cod_order % is still executable by anon/authenticated', fn.signature;
    end if;
    if not fn.service_exec then
      raise exception 'create_cod_order % lost service_role execute', fn.signature;
    end if;
  end loop;
end $$;
