begin;
select plan(4);

insert into auth.users (
  id, aud, role, email, encrypted_password,
  email_confirmed_at, created_at, updated_at
) values
  ('a0610000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'council-owner@example.invalid', '', now(), now(), now()),
  ('a0610000-0000-4000-8000-000000000002', 'authenticated', 'authenticated', 'council-former@example.invalid', '', now(), now(), now());

insert into public.families (id, name)
values ('a0610000-0000-4000-8000-000000000010', 'Council media membership family');

insert into public.family_members (family_id, user_id, role)
values
  ('a0610000-0000-4000-8000-000000000010', 'a0610000-0000-4000-8000-000000000001', 'owner'),
  ('a0610000-0000-4000-8000-000000000010', 'a0610000-0000-4000-8000-000000000002', 'member');

insert into public.family_posts (id, family_id, author_id, content)
values (
  'a0610000-0000-4000-8000-000000000020',
  'a0610000-0000-4000-8000-000000000010',
  'a0610000-0000-4000-8000-000000000002',
  'Council media deletion membership test'
);

insert into public.post_media
  (id, post_id, family_id, media_type, storage_path, mime_type)
values (
  'a0610000-0000-4000-8000-000000000030',
  'a0610000-0000-4000-8000-000000000020',
  'a0610000-0000-4000-8000-000000000010',
  'image',
  'a0610000-0000-4000-8000-000000000010/a0610000-0000-4000-8000-000000000020/photo.jpg',
  'image/jpeg'
);

insert into storage.objects (bucket_id, name, owner, owner_id, metadata)
values (
  'family-media',
  'a0610000-0000-4000-8000-000000000010/a0610000-0000-4000-8000-000000000020/photo.jpg',
  'a0610000-0000-4000-8000-000000000002',
  'a0610000-0000-4000-8000-000000000002',
  '{"mimetype":"image/jpeg","size":123}'::jsonb
);

set local role authenticated;
select set_config('request.jwt.claim.sub', 'a0610000-0000-4000-8000-000000000002', true);
select set_config('storage.allow_delete_query', 'true', true);

select lives_ok(
  $$delete from storage.objects
    where bucket_id = 'family-media'
      and name = 'a0610000-0000-4000-8000-000000000010/a0610000-0000-4000-8000-000000000020/photo.jpg'$$,
  'an active Council post author can delete their own media'
);

reset role;
select is(
  (select count(*)::int
   from storage.objects
   where bucket_id = 'family-media'
     and name = 'a0610000-0000-4000-8000-000000000010/a0610000-0000-4000-8000-000000000020/photo.jpg'),
  0,
  'an active Council author actually removes the media object'
);

delete from public.family_members
where family_id = 'a0610000-0000-4000-8000-000000000010'
  and user_id = 'a0610000-0000-4000-8000-000000000002';

-- Recreate the object as the migration owner after membership revocation.
insert into storage.objects (bucket_id, name, owner, owner_id, metadata)
values (
  'family-media',
  'a0610000-0000-4000-8000-000000000010/a0610000-0000-4000-8000-000000000020/photo.jpg',
  'a0610000-0000-4000-8000-000000000002',
  'a0610000-0000-4000-8000-000000000002',
  '{"mimetype":"image/jpeg","size":123}'::jsonb
);

set local role authenticated;
select set_config('request.jwt.claim.sub', 'a0610000-0000-4000-8000-000000000002', true);
select set_config('storage.allow_delete_query', 'true', true);

select lives_ok(
  $$delete from storage.objects
    where bucket_id = 'family-media'
      and name = 'a0610000-0000-4000-8000-000000000010/a0610000-0000-4000-8000-000000000020/photo.jpg'$$,
  'a former Council author cannot delete media after leaving the family'
);

reset role;
select is(
  (select count(*)::int
   from storage.objects
   where bucket_id = 'family-media'
     and name = 'a0610000-0000-4000-8000-000000000010/a0610000-0000-4000-8000-000000000020/photo.jpg'),
  1,
  'the former member media object remains stored'
);

select * from finish();
rollback;
