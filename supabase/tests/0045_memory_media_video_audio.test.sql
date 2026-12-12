begin;
select * from no_plan();

insert into auth.users (
  id, aud, role, email, encrypted_password,
  email_confirmed_at, created_at, updated_at
) values (
  'a0450000-0000-4000-8000-000000000001',
  'authenticated', 'authenticated', 'memory-media-a@example.invalid', '', now(), now(), now()
);

insert into public.families (id, name)
values ('a0450000-0000-4000-8000-000000000010', 'MVP Memory Media Family');

insert into public.family_members (family_id, user_id, role)
values ('a0450000-0000-4000-8000-000000000010', 'a0450000-0000-4000-8000-000000000001', 'owner');

insert into public.family_memories
  (id, family_id, media_type, title, memory_date, created_by, storage_path)
values
  ('a0450000-0000-4000-8000-000000000101', 'a0450000-0000-4000-8000-000000000010', 'video', 'MP4 video',
   current_date, 'a0450000-0000-4000-8000-000000000001',
   'a0450000-0000-4000-8000-000000000010/memories/a0450000-0000-4000-8000-000000000101.mp4'),
  ('a0450000-0000-4000-8000-000000000102', 'a0450000-0000-4000-8000-000000000010', 'audio', 'M4A voice memory',
   current_date, 'a0450000-0000-4000-8000-000000000001',
   'a0450000-0000-4000-8000-000000000010/memories/a0450000-0000-4000-8000-000000000102.m4a');

select is(
  (select allowed_mime_types from storage.buckets where id = 'family-media'),
  array['image/jpeg', 'image/png', 'image/webp', 'image/heic']::text[],
  'family-media bucket accepts only photo MIME types in the MVP'
);

select ok(
  not exists (
    select 1 from pg_policies
    where schemaname = 'storage'
      and tablename = 'objects'
      and policyname = 'family_media_memory_insert'
  ),
  'memory media uploads are disabled at the Storage policy layer'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', 'a0450000-0000-4000-8000-000000000001', true);

select throws_ok(
  $$insert into storage.objects (bucket_id, name, owner, owner_id, metadata)
    values ('family-media', 'a0450000-0000-4000-8000-000000000010/memories/a0450000-0000-4000-8000-000000000101.mp4',
      'a0450000-0000-4000-8000-000000000001', 'a0450000-0000-4000-8000-000000000001',
      '{"mimetype":"video/mp4","size":1048576}'::jsonb)$$,
  '42501', 'new row violates row-level security policy for table "objects"',
  'valid MP4 memory uploads are blocked while Memories are outside the MVP'
);

select throws_ok(
  $$insert into storage.objects (bucket_id, name, owner, owner_id, metadata)
    values ('family-media', 'a0450000-0000-4000-8000-000000000010/memories/a0450000-0000-4000-8000-000000000102.m4a',
      'a0450000-0000-4000-8000-000000000001', 'a0450000-0000-4000-8000-000000000001',
      '{"mimetype":"audio/m4a","size":1048576}'::jsonb)$$,
  '42501', 'new row violates row-level security policy for table "objects"',
  'valid M4A voice uploads are blocked while Memories are outside the MVP'
);

select is(
  (select count(*)::int from storage.objects where bucket_id = 'family-media'),
  0,
  'no memory video or voice objects were uploaded'
);

reset role;
select * from finish();
rollback;
