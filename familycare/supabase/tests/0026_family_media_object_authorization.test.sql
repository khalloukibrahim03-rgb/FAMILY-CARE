begin;
select * from no_plan();

insert into auth.users (
  id, aud, role, email, encrypted_password,
  email_confirmed_at, created_at, updated_at
) values
  ('a0260000-0000-4000-8000-000000000001',
   'authenticated', 'authenticated', 'media-owner@example.invalid',
   '', now(), now(), now()),
  ('a0260000-0000-4000-8000-000000000002',
   'authenticated', 'authenticated', 'media-member@example.invalid',
   '', now(), now(), now());

insert into public.families (id, name)
values ('a0260000-0000-4000-8000-000000000010', 'Media privacy test');

insert into public.family_members (family_id, user_id, role)
values
  ('a0260000-0000-4000-8000-000000000010',
   'a0260000-0000-4000-8000-000000000001', 'owner'),
  ('a0260000-0000-4000-8000-000000000010',
   'a0260000-0000-4000-8000-000000000002', 'member');

insert into public.family_posts (id, family_id, author_id, content, visibility)
values
  ('a0260000-0000-4000-8000-000000000101',
   'a0260000-0000-4000-8000-000000000010',
   'a0260000-0000-4000-8000-000000000001', 'Family-visible post', 'family'),
  ('a0260000-0000-4000-8000-000000000102',
   'a0260000-0000-4000-8000-000000000010',
   'a0260000-0000-4000-8000-000000000001', 'Admin-only post', 'admins');

select is(
  (select count(*)::int from public.family_posts
   where id = 'a0260000-0000-4000-8000-000000000101'
     and family_id = 'a0260000-0000-4000-8000-000000000010'),
  1,
  'media fixture parent post exists in the expected family'
);

select throws_ok(
  $cmd$insert into public.post_media
    (id, post_id, family_id, media_type, storage_path, mime_type)
    values (
      'a0260000-0000-4000-8000-000000000299',
      'a0260000-0000-4000-8000-000000000101',
      (select family_id from public.family_posts where id = 'a0260000-0000-4000-8000-000000000101'),
      'image',
      'a0260000-0000-4000-8000-000000000010/a0260000-0000-4000-8000-000000000102/wrong-post.jpg',
      'image/jpeg'
    )$cmd$,
  'P0001',
  'post_media storage path must match its post',
  'media object paths cannot be reassigned to another post'
);

insert into public.post_media
  (id, post_id, family_id, media_type, storage_path, mime_type)
values
  ('a0260000-0000-4000-8000-000000000201',
   'a0260000-0000-4000-8000-000000000101',
   'a0260000-0000-4000-8000-000000000010',
   'image', 'a0260000-0000-4000-8000-000000000010/a0260000-0000-4000-8000-000000000101/family.jpg',
   'image/jpeg'),
  ('a0260000-0000-4000-8000-000000000202',
   'a0260000-0000-4000-8000-000000000102',
   'a0260000-0000-4000-8000-000000000010',
   'image', 'a0260000-0000-4000-8000-000000000010/a0260000-0000-4000-8000-000000000102/admin.jpg',
   'image/jpeg');

insert into storage.objects (bucket_id, name)
values
  ('family-media', 'a0260000-0000-4000-8000-000000000010/a0260000-0000-4000-8000-000000000101/family.jpg'),
  ('family-media', 'a0260000-0000-4000-8000-000000000010/a0260000-0000-4000-8000-000000000102/admin.jpg');

set local role authenticated;
select set_config(
  'request.jwt.claim.sub',
  'a0260000-0000-4000-8000-000000000002',
  true
);

select is(
  (select count(*)::int from storage.objects
   where bucket_id = 'family-media'
     and name = 'a0260000-0000-4000-8000-000000000010/a0260000-0000-4000-8000-000000000102/admin.jpg'),
  0,
  'ordinary family members cannot read admin-only post media'
);

select is(
  (select count(*)::int from storage.objects
   where bucket_id = 'family-media'
     and name = 'a0260000-0000-4000-8000-000000000010/a0260000-0000-4000-8000-000000000101/family.jpg'),
  1,
  'family members can read media attached to family-visible posts'
);

select throws_ok(
  $cmd$delete from storage.objects
    where bucket_id = 'family-media'
      and name = 'a0260000-0000-4000-8000-000000000010/a0260000-0000-4000-8000-000000000101/family.jpg'$cmd$,
  '42501',
  'Direct deletion from storage tables is not allowed. Use the Storage API instead.',
  'Storage objects cannot be deleted through direct SQL'
);

select throws_ok(
  $cmd$insert into public.post_media
    (id, post_id, family_id, media_type, storage_path, mime_type)
    values (
      'a0260000-0000-4000-8000-000000000203',
      'a0260000-0000-4000-8000-000000000101',
      'a0260000-0000-4000-8000-000000000010',
      'image',
      'a0260000-0000-4000-8000-000000000010/a0260000-0000-4000-8000-000000000101/other-member.jpg',
      'image/jpeg'
    )$cmd$,
  '42501',
  'new row violates row-level security policy for table "post_media"',
  'a family member cannot attach new media to another member post'
);

delete from public.post_media
where id = 'a0260000-0000-4000-8000-000000000201';

reset role;

select ok(
  (select qual like '%app.is_family_member%'
      and qual like '%family_posts%'
      and qual like '%p.author_id%'
   from pg_policies
   where schemaname = 'storage'
     and tablename = 'objects'
     and policyname = 'family_media_delete'),
  'Storage delete policy requires active membership and post ownership/admin rights'
);

select is(
  (select count(*)::int from public.post_media
   where id = 'a0260000-0000-4000-8000-000000000201'),
  1,
  'a family member cannot delete another member post media metadata'
);

select throws_ok(
  $cmd$delete from public.family_posts
    where id = 'a0260000-0000-4000-8000-000000000101'$cmd$,
  'P0001',
  'remove storage object before deleting media metadata',
  'a database cascade cannot delete a post while its Storage object exists'
);

select is(
  (select count(*)::int from public.family_posts
   where id = 'a0260000-0000-4000-8000-000000000101'),
  1,
  'the post remains when its Storage object has not been removed'
);

reset role;

select set_config('storage.allow_delete_query', 'true', true);
delete from storage.objects
where bucket_id = 'family-media'
  and name = 'a0260000-0000-4000-8000-000000000010/a0260000-0000-4000-8000-000000000101/family.jpg';
select set_config('storage.allow_delete_query', 'false', true);

set local role authenticated;
select set_config(
  'request.jwt.claim.sub',
  'a0260000-0000-4000-8000-000000000001',
  true
);
select set_config('request.jwt.claim.role', 'authenticated', true);

delete from public.family_posts
where id = 'a0260000-0000-4000-8000-000000000101';

reset role;

select is(
  (select count(*)::int from public.post_media
   where id = 'a0260000-0000-4000-8000-000000000201'),
  0,
  'the post author can delete the post after its Storage object is removed'
);

select * from finish();
rollback;
