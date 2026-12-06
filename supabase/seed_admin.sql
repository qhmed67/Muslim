-- Temporary admin login: username "admin", password "admin".
-- TODO(owner): replace with a real account before launch.
do $$
declare
  v_uid uuid;
  v_email text := 'admin@admin.muslim.app';
begin
  select id into v_uid from auth.users where email = v_email;

  if v_uid is null then
    v_uid := gen_random_uuid();
    insert into auth.users (
      id, instance_id, aud, role, email, encrypted_password,
      email_confirmed_at, created_at, updated_at,
      raw_app_meta_data, raw_user_meta_data, is_super_admin, is_sso_user, is_anonymous,
      confirmation_token, recovery_token, email_change, email_change_token_new
    ) values (
      v_uid, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
      v_email, crypt('admin', gen_salt('bf')),
      now(), now(), now(),
      '{"provider":"email","providers":["email"]}'::jsonb,
      '{}'::jsonb, false, false, false,
      '', '', '', ''
    );

    insert into auth.identities (
      id, provider_id, user_id, provider, identity_data, created_at, updated_at
    ) values (
      gen_random_uuid(), v_uid::text, v_uid, 'email',
      jsonb_build_object('sub', v_uid::text, 'email', v_email, 'email_verified', true),
      now(), now()
    );
  end if;

  insert into public.admins (user_id, name)
  values (v_uid, 'admin')
  on conflict (user_id) do update set name = 'admin';
end $$;
