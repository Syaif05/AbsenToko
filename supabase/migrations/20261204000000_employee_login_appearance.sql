begin;

create table public.employee_login_appearance (
  id integer primary key check (id = 1),
  revision uuid not null default gen_random_uuid(),
  heading text not null default 'Mulai hari dengan semangat.'
    check (char_length(btrim(heading)) between 1 and 80),
  theme text not null default 'forest' check (theme in ('forest', 'ocean', 'amber', 'plum')),
  decoration text not null default 'tea' check (decoration in ('tea', 'dots', 'plain')),
  show_date boolean not null default true,
  banner_size text not null default 'medium' check (banner_size in ('small', 'medium', 'large')),
  banner_fit text not null default 'contain' check (banner_fit in ('contain', 'cover')),
  banner_path text check (banner_path ~ '^banner/[0-9a-f-]{36}[.]jpg$')
);

alter table public.employee_login_appearance enable row level security;
revoke all on public.employee_login_appearance from public, anon, authenticated;
grant select on public.employee_login_appearance to anon, authenticated;
grant update (revision, heading, theme, decoration, show_date, banner_size, banner_fit, banner_path)
  on public.employee_login_appearance to authenticated;

insert into public.employee_login_appearance (id) values (1);

create policy employee_login_public_read on public.employee_login_appearance
  for select to anon, authenticated using (true);

create policy employee_login_owner_update on public.employee_login_appearance
  for update to authenticated
  using (exists (select 1 from public.owner_profiles where user_id = (select auth.uid()) and role = 'owner'))
  with check (
    exists (select 1 from public.owner_profiles where user_id = (select auth.uid()) and role = 'owner')
    and (banner_path is null or exists (
      select 1 from storage.objects where bucket_id = 'employee-login-banners' and name = banner_path
    ))
  );

-- Only artwork intended for the public employee login belongs in this bucket.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('employee-login-banners', 'employee-login-banners', true, 768000, array['image/jpeg']);

create policy employee_login_banner_owner_guard on storage.objects
  as restrictive for all to authenticated
  using (bucket_id is distinct from 'employee-login-banners' or (
    name ~ '^banner/[0-9a-f-]{36}[.]jpg$'
    and exists (select 1 from public.owner_profiles where user_id = (select auth.uid()) and role = 'owner')
  ))
  with check (bucket_id is distinct from 'employee-login-banners' or (
    name ~ '^banner/[0-9a-f-]{36}[.]jpg$'
    and exists (select 1 from public.owner_profiles where user_id = (select auth.uid()) and role = 'owner')
  ));

create policy employee_login_banner_anon_guard on storage.objects
  as restrictive for all to anon
  using (bucket_id is distinct from 'employee-login-banners')
  with check (bucket_id is distinct from 'employee-login-banners');

create policy employee_login_banner_owner_list on storage.objects
  for select to authenticated using (bucket_id = 'employee-login-banners');

create policy employee_login_banner_owner_upload on storage.objects
  for insert to authenticated with check (bucket_id = 'employee-login-banners');

create policy employee_login_banner_owner_remove on storage.objects
  for delete to authenticated using (bucket_id = 'employee-login-banners');

create policy employee_login_banner_keep_active on storage.objects
  as restrictive for delete to authenticated using (
    bucket_id is distinct from 'employee-login-banners' or not exists (
      select 1 from public.employee_login_appearance where banner_path = storage.objects.name
    )
  );

create policy employee_login_banner_immutable on storage.objects
  as restrictive for update to anon, authenticated
  using (bucket_id is distinct from 'employee-login-banners')
  with check (bucket_id is distinct from 'employee-login-banners');

commit;
