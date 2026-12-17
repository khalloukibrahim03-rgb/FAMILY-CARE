begin;
select * from no_plan();

insert into auth.users (
  id, aud, role, email, encrypted_password,
  email_confirmed_at, created_at, updated_at
) values (
  'a0470000-0000-4000-8000-000000000001',
  'authenticated', 'authenticated', 'council-media@example.invalid',
  '', now(), now(), now()
), (
  'a0470000-0000-4000-8000-000000000002',
  'authenticated', 'authenticated', 'council-owner@example.invalid',
  '', now(), now(), now()
);

insert into public.families (id, name)
values ('a0470000-0000-4000-8000-000000000010', 'Council Media Family');

insert into public.family_members (family_id, user_id, role)
values (
  'a0470000-0000-4000-8000-000000000010',
  'a0470000-0000-4000-8000-000000000001',
  'member'
), (
  'a0470000-0000-4000-8000-000000000010',
  'a0470000-0000-4000-8000-000000000002',
  'owner'
);

insert into public.family_posts (id, family_id, author_id, content)
values
  ('a0470000-0000-4000-8000-000000000100',
   'a0470000-0000-4000-8000-000000000010',
   'a0470000-0000-4000-8000-000000000001', 'Media policy post'),
  ('a0470000-0000-4000-8000-000000000200',
   'a0470000-0000-4000-8000-000000000010',
   'a0470000-0000-4000-8000-000000000001', 'Attachment limit post');

insert into public.post_media
  (id, post_id, family_id, media_type, storage_path, mime_type, duration_seconds, position)
values
  ('a0470000-0000-4000-8000-000000000101',
   'a0470000-0000-4000-8000-000000000100',
   'a0470000-0000-4000-8000-000000000010', 'image',
   'a0470000-0000-4000-8000-000000000010/a0470000-0000-4000-8000-000000000100/photo.jpg',
   'image/jpeg', null, 0),
  ('a0470000-0000-4000-8000-000000000102',
   'a0470000-0000-4000-8000-000000000100',
   'a0470000-0000-4000-8000-000000000010', 'video',
   'a0470000-0000-4000-8000-000000000010/a0470000-0000-4000-8000-000000000100/clip.mp4',
   'video/mp4', 120, 1),
  ('a0470000-0000-4000-8000-000000000103',
   'a0470000-0000-4000-8000-000000000100',
   'a0470000-0000-4000-8000-000000000010', 'audio',
   'a0470000-0000-4000-8000-000000000010/a0470000-0000-4000-8000-000000000100/voice.webm',
   'audio/webm', 120, 2),
  ('a0470000-0000-4000-8000-000000000104',
   'a0470000-0000-4000-8000-000000000100',
   'a0470000-0000-4000-8000-000000000010', 'image',
   'a0470000-0000-4000-8000-000000000010/a0470000-0000-4000-8000-000000000100/wrong-mime.jpg',
   'image/jpeg', null, 3),
  ('a0470000-0000-4000-8000-000000000105',
   'a0470000-0000-4000-8000-000000000100',
   'a0470000-0000-4000-8000-000000000010', 'image',
   'a0470000-0000-4000-8000-000000000010/a0470000-0000-4000-8000-000000000100/revoked-member.jpg',
   'image/jpeg', null, 4);

select throws_ok(
  'insert into public.post_media (post_id, family_id, media_type, storage_path, mime_type) values (''a0470000-0000-4000-8000-000000000100'', ''a0470000-0000-4000-8000-000000000010'', ''image'', ''a0470000-0000-4000-8000-000000000010/a0470000-0000-4000-8000-000000000100/bad.gif'', ''image/gif'')',
  '23514', 'post_media_mime_type_invalid',
  'post media metadata rejects unsupported MIME types'
);

select throws_ok(
  'insert into public.post_media (post_id, family_id, media_type, storage_path, mime_type, duration_seconds) values (''a0470000-0000-4000-8000-000000000100'', ''a0470000-0000-4000-8000-000000000010'', ''video'', ''a0470000-0000-4000-8000-000000000100/too-long.mp4'', ''video/mp4'', 121)',
  '23514', 'post_media_duration_limit_exceeded',
  'post media metadata rejects videos and voice notes longer than two minutes'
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
  'insert into public.post_media (post_id, family_id, media_type, storage_path, mime_type, position) values (''a0470000-0000-4000-8000-000000000200'', ''a0470000-0000-4000-8000-000000000010'', ''image'', ''a0470000-0000-4000-8000-000000000010/a0470000-0000-4000-8000-000000000200/7.jpg'', ''image/jpeg'', 6)',
  '23514', 'post_media_limit_exceeded',
  'a post cannot attach more than six media objects'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', 'a0470000-0000-4000-8000-000000000001', true);

select lives_ok(
  'insert into storage.objects (bucket_id, name, owner, owner_id, metadata) values (''family-media'', ''a0470000-0000-4000-8000-000000000010/a0470000-0000-4000-8000-000000000100/photo.jpg'', ''a0470000-0000-4000-8000-000000000001'', ''a0470000-0000-4000-8000-000000000001'', ''{"mimetype":"image/jpeg","size":10485760}''::jsonb)',
  'a post author can upload a photo at the 10 MiB limit'
);

select lives_ok(
  'insert into storage.objects (bucket_id, name, owner, owner_id, metadata) values (''family-media'', ''a0470000-0000-4000-8000-000000000010/a0470000-0000-4000-8000-000000000100/clip.mp4'', ''a0470000-0000-4000-8000-000000000001'', ''a0470000-0000-4000-8000-000000000001'', ''{"mimetype":"video/mp4","size":52428800}''::jsonb)',
  'a post author can upload a video at the 50 MiB limit'
);

select lives_ok(
  'insert into storage.objects (bucket_id, name, owner, owner_id, metadata) values (''family-media'', ''a0470000-0000-4000-8000-000000000010/a0470000-0000-4000-8000-000000000100/voice.webm'', ''a0470000-0000-4000-8000-000000000001'', ''a0470000-0000-4000-8000-000000000001'', ''{"mimetype":"audio/webm","size":15728640}''::jsonb)',
  'a post author can upload a voice memory at the 15 MiB limit'
);

select throws_ok(
  'insert into storage.objects (bucket_id, name, owner, owner_id, metadata) values (''family-media'', ''a0470000-0000-4000-8000-000000000010/a0470000-0000-4000-8000-000000000100/oversize.jpg'', ''a0470000-0000-4000-8000-000000000001'', ''a0470000-0000-4000-8000-000000000001'', ''{"mimetype":"image/jpeg","size":10485761}''::jsonb)',
  '42501', 'new row violates row-level security policy for table "objects"',
  'Storage rejects photos larger than 10 MiB'
);

select throws_ok(
  'insert into storage.objects (bucket_id, name, owner, owner_id, metadata) values (''family-media'', ''a0470000-0000-4000-8000-000000000010/a0470000-0000-4000-8000-000000000100/oversize.mp4'', ''a0470000-0000-4000-8000-000000000001'', ''a0470000-0000-4000-8000-000000000001'', ''{"mimetype":"video/mp4","size":52428801}''::jsonb)',
  '42501', 'new row violates row-level security policy for table "objects"',
  'Storage rejects videos larger than 50 MiB'
);

select throws_ok(
  'insert into storage.objects (bucket_id, name, owner, owner_id, metadata) values (''family-media'', ''a0470000-0000-4000-8000-000000000010/a0470000-0000-4000-8000-000000000100/oversize.webm'', ''a0470000-0000-4000-8000-000000000001'', ''a0470000-0000-4000-8000-000000000001'', ''{"mimetype":"audio/webm","size":15728641}''::jsonb)',
  '42501', 'new row violates row-level security policy for table "objects"',
  'Storage rejects voice recordings larger than 15 MiB'
);

select throws_ok(
  'insert into storage.objects (bucket_id, name, owner, owner_id, metadata) values (''family-media'', ''a0470000-0000-4000-8000-000000000010/a0470000-0000-4000-8000-000000000100/no-row.mp4'', ''a0470000-0000-4000-8000-000000000001'', ''a0470000-0000-4000-8000-000000000001'', ''{"mimetype":"video/mp4","size":1024}''::jsonb)',
  '42501', 'new row violates row-level security policy for table "objects"',
  'Storage rejects uploads without a matching post_media metadata row'
);

select is((select count(*)::int from storage.objects where bucket_id = 'family-media'), 3,
  'only the three authorized council media objects were uploaded');

reset role;
select set_config('request.jwt.claim.sub', 'a0470000-0000-4000-8000-000000000002', true);
delete from public.family_members
where family_id = 'a0470000-0000-4000-8000-000000000010'
  and user_id = 'a0470000-0000-4000-8000-000000000001';

set local role authenticated;
select set_config('request.jwt.claim.sub', 'a0470000-0000-4000-8000-000000000001', true);
select throws_ok(
  'insert into storage.objects (bucket_id, name, owner, owner_id, metadata) values (''family-media'', ''a0470000-0000-4000-8000-000000000010/a0470000-0000-4000-8000-000000000100/revoked-member.jpg'', ''a0470000-0000-4000-8000-000000000001'', ''a0470000-0000-4000-8000-000000000001'', ''{"mimetype":"image/jpeg","size":1024}''::jsonb)',
  '42501', 'new row violates row-level security policy for table "objects"',
  'a former family member cannot upload media to a post after membership is revoked'
);

reset role;
select * from finish();
rollback;
