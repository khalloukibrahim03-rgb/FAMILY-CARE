begin;
select * from no_plan();

insert into auth.users (
  id, aud, role, email, encrypted_password,
  email_confirmed_at, created_at, updated_at
) values
  ('a0470000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'council-media@example.invalid', '', now(), now(), now()),
  ('a0470000-0000-4000-8000-000000000002', 'authenticated', 'authenticated', 'council-owner@example.invalid', '', now(), now(), now());

insert into public.families (id, name)
values ('a0470000-0000-4000-8000-000000000010', 'Council Media Family');

insert into public.family_members (family_id, user_id, role)
values
  ('a0470000-0000-4000-8000-000000000010', 'a0470000-0000-4000-8000-000000000001', 'member'),
  ('a0470000-0000-4000-8000-000000000010', 'a0470000-0000-4000-8000-000000000002', 'owner');

insert into public.family_posts (id, family_id, author_id, content)
values
  ('a0470000-0000-4000-8000-000000000100', 'a0470000-0000-4000-8000-000000000010',
   'a0470000-0000-4000-8000-000000000001', 'Media policy post'),
  ('a0470000-0000-4000-8000-000000000200', 'a0470000-0000-4000-8000-000000000010',
   'a0470000-0000-4000-8000-000000000001', 'Attachment limit post');

-- The pilot accepts image metadata only.
insert into public.post_media
  (id, post_id, family_id, media_type, storage_path, mime_type, duration_seconds, position)
values
  ('a0470000-0000-4000-8000-000000000101',
   'a0470000-0000-4000-8000-000000000100',
   'a0470000-0000-4000-8000-000000000010', 'image',
   'a0470000-0000-4000-8000-000000000010/a0470000-0000-4000-8000-000000000100/photo.jpg',
   'image/jpeg', null, 0);

select throws_ok(
  $$insert into public.post_media (post_id, family_id, media_type, storage_path, mime_type)
    values ('a0470000-0000-4000-8000-000000000100', 'a0470000-0000-4000-8000-000000000010',
      'image', 'a0470000-0000-4000-8000-000000000100/bad.gif', 'image/gif')$$,
  '23514', 'post_media_mime_type_invalid',
  'post media metadata rejects unsupported image MIME types'
);

select throws_ok(
  $$insert into public.post_media (post_id, family_id, media_type, storage_path, mime_type, duration_seconds)
    values ('a0470000-0000-4000-8000-000000000100', 'a0470000-0000-4000-8000-000000000010',
      'video', 'a0470000-0000-4000-8000-000000000100/clip.mp4', 'video/mp4', 120)$$,
  '23514', 'post_media_mvp_image_only',
  'Council video metadata is rejected in the MVP'
);

select throws_ok(
  $$insert into public.post_media (post_id, family_id, media_type, storage_path, mime_type, duration_seconds)
    values ('a0470000-0000-4000-8000-000000000100', 'a0470000-0000-4000-8000-000000000010',
      'audio', 'a0470000-0000-4000-8000-000000000100/voice.webm', 'audio/webm', 120)$$,
  '23514', 'post_media_mvp_image_only',
  'Council voice metadata is rejected in the MVP'
);

insert into public.post_media
  (id, post_id, family_id, media_type, storage_path, mime_type, position)
values
  ('a0470000-0000-4000-8000-000000000201', 'a0470000-0000-4000-8000-000000000200',
   'a0470000-0000-4000-8000-000000000010', 'image',
   'a0470000-0000-4000-8000-000000000010/a0470000-0000-4000-8000-000000000200/1.jpg', 'image/jpeg', 0),
  ('a0470000-0000-4000-8000-000000000202', 'a0470000-0000-4000-8000-000000000200',
   'a0470000-0000-4000-8000-000000000010', 'image',
   'a0470000-0000-4000-8000-000000000010/a0470000-0000-4000-8000-000000000200/2.jpg', 'image/jpeg', 1),
  ('a0470000-0000-4000-8000-000000000203', 'a0470000-0000-4000-8000-000000000200',
   'a0470000-0000-4000-8000-000000000010', 'image',
   'a0470000-0000-4000-8000-000000000010/a0470000-0000-4000-8000-000000000200/3.jpg', 'image/jpeg', 2),
  ('a0470000-0000-4000-8000-000000000204', 'a0470000-0000-4000-8000-000000000200',
   'a0470000-0000-4000-8000-000000000010', 'image',
   'a0470000-0000-4000-8000-000000000010/a0470000-0000-4000-8000-000000000200/4.jpg', 'image/jpeg', 3),
  ('a0470000-0000-4000-8000-000000000205', 'a0470000-0000-4000-8000-000000000200',
   'a0470000-0000-4000-8000-000000000010', 'image',
   'a0470000-0000-4000-8000-000000000010/a0470000-0000-4000-8000-000000000200/5.jpg', 'image/jpeg', 4),
  ('a0470000-0000-4000-8000-000000000206', 'a0470000-0000-4000-8000-000000000200',
   'a0470000-0000-4000-8000-000000000010', 'image',
   'a0470000-0000-4000-8000-000000000010/a0470000-0000-4000-8000-000000000200/6.jpg', 'image/jpeg', 5);

select throws_ok(
  $$insert into public.post_media (post_id, family_id, media_type, storage_path, mime_type, position)
    values ('a0470000-0000-4000-8000-000000000200', 'a0470000-0000-4000-8000-000000000010',
      'image', 'a0470000-0000-4000-8000-000000000010/a0470000-0000-4000-8000-000000000200/7.jpg',
      'image/jpeg', 6)$$,
  '23514', 'post_media_limit_exceeded',
  'a post cannot attach more than six images'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', 'a0470000-0000-4000-8000-000000000001', true);

select lives_ok(
  $$insert into storage.objects (bucket_id, name, owner, owner_id, metadata)
    values ('family-media', 'a0470000-0000-4000-8000-000000000010/a0470000-0000-4000-8000-000000000100/photo.jpg',
      'a0470000-0000-4000-8000-000000000001', 'a0470000-0000-4000-8000-000000000001',
      '{"mimetype":"image/jpeg","size":10485760}'::jsonb)$$,
  'a post author can upload a photo at the 10 MiB limit'
);

select throws_ok(
  $$insert into storage.objects (bucket_id, name, owner, owner_id, metadata)
    values ('family-media', 'a0470000-0000-4000-8000-000000000010/a0470000-0000-4000-8000-000000000100/clip.mp4',
      'a0470000-0000-4000-8000-000000000001', 'a0470000-0000-4000-8000-000000000001',
      '{"mimetype":"video/mp4","size":1048576}'::jsonb)$$,
  '42501', 'new row violates row-level security policy for table "objects"',
  'Council video objects are rejected by Storage'
);

select throws_ok(
  $$insert into storage.objects (bucket_id, name, owner, owner_id, metadata)
    values ('family-media', 'a0470000-0000-4000-8000-000000000010/a0470000-0000-4000-8000-000000000100/voice.webm',
      'a0470000-0000-4000-8000-000000000001', 'a0470000-0000-4000-8000-000000000001',
      '{"mimetype":"audio/webm","size":1048576}'::jsonb)$$,
  '42501', 'new row violates row-level security policy for table "objects"',
  'Council voice objects are rejected by Storage'
);

select throws_ok(
  $$insert into storage.objects (bucket_id, name, owner, owner_id, metadata)
    values ('family-media', 'a0470000-0000-4000-8000-000000000010/a0470000-0000-4000-8000-000000000100/oversize.jpg',
      'a0470000-0000-4000-8000-000000000001', 'a0470000-0000-4000-8000-000000000001',
      '{"mimetype":"image/jpeg","size":10485761}'::jsonb)$$,
  '42501', 'new row violates row-level security policy for table "objects"',
  'Storage rejects photos larger than 10 MiB'
);

select is((select count(*)::int from storage.objects where bucket_id = 'family-media'), 1,
  'only the authorized Council photo object was uploaded');

reset role;
select set_config('request.jwt.claim.sub', 'a0470000-0000-4000-8000-000000000002', true);
delete from public.family_members
where family_id = 'a0470000-0000-4000-8000-000000000010'
  and user_id = 'a0470000-0000-4000-8000-000000000001';

set local role authenticated;
select set_config('request.jwt.claim.sub', 'a0470000-0000-4000-8000-000000000001', true);
select throws_ok(
  $$insert into storage.objects (bucket_id, name, owner, owner_id, metadata)
    values ('family-media', 'a0470000-0000-4000-8000-000000000010/a0470000-0000-4000-8000-000000000100/revoked-member.jpg',
      'a0470000-0000-4000-8000-000000000001', 'a0470000-0000-4000-8000-000000000001',
      '{"mimetype":"image/jpeg","size":1024}'::jsonb)$$,
  '42501', 'new row violates row-level security policy for table "objects"',
  'a former family member cannot upload media after membership is revoked'
);

reset role;
select * from finish();
rollback;
