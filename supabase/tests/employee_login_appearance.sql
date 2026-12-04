begin;

do $$
declare
  owner_id uuid;
  banner text := 'banner/' || gen_random_uuid() || '.jpg';
  missing_banner text := 'banner/' || gen_random_uuid() || '.jpg';
begin
  select user_id into strict owner_id from public.owner_profiles limit 1;

  set local role anon;
  if not exists (select 1 from public.employee_login_appearance where id = 1)
    or has_column_privilege('public.employee_login_appearance', 'heading', 'update')
  then raise exception 'guest must only be able to read the login appearance'; end if;
  reset role;

  perform set_config('request.jwt.claim.sub', gen_random_uuid()::text, true);
  set local role authenticated;
  update public.employee_login_appearance set heading = 'Non-owner' where id = 1;
  if found then raise exception 'non-owner updated the login appearance'; end if;
  begin
    insert into storage.objects (bucket_id, name) values ('employee-login-banners', banner);
    raise exception 'non-owner uploaded a banner';
  exception when insufficient_privilege then null;
  end;

  perform set_config('request.jwt.claim.sub', owner_id::text, true);
  insert into storage.objects (bucket_id, name) values ('employee-login-banners', banner);
  begin
    update public.employee_login_appearance set banner_path = missing_banner where id = 1;
    raise exception 'missing object accepted as the active banner';
  exception when insufficient_privilege then null;
  end;

  update public.employee_login_appearance
  set revision = gen_random_uuid(), heading = 'Selamat bertugas', theme = 'plum', banner_path = banner where id = 1;
  if not found then raise exception 'owner could not save the login appearance'; end if;

  delete from storage.objects where bucket_id = 'employee-login-banners' and name = banner;
  if found then raise exception 'active banner was removed'; end if;

  update public.employee_login_appearance set banner_path = null where id = 1;
  delete from storage.objects where bucket_id = 'employee-login-banners' and name = banner;
  if not found then raise exception 'owner could not remove the previous banner'; end if;
  reset role;
end $$;

rollback;
