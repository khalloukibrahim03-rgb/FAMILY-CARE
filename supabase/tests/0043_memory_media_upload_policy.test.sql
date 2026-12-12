begin;
select * from no_plan();

insert into auth.users (
  id, aud, role, email, encrypted_password,
  email_confirmed_at, created_at, updated_at
) values
  ('a0440000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'memory-a@example.invalid', '', now(), now(), now()),
  ('a0440000-0000-4000-8000-000000000002', 'authenticated', 'authenticated', 'memory-b@example.invalid', '', now(), now(), now());

insert into public.families (id, name)
values
  ('a0440000-0000-4000-8000-000000000010', 'Memory Family A'),
  ('a0440000-0000-4000-8000-000000000020', 'Memory Family B');

insert into public.family_members (family_id, user_id, role)
values
  ('a0440000-0000-4000-8000-000000000010', 'a0440000-0000-4000-8000-000000000001', 'owner'),
  ('a0440000-0000-4000-8000-000000000020', 'a0440000-0000-4000-8000-000000000002', 'owner');

insert into public.family_memories
  (id, family_id, media_type, title, memory_date, created_by, storage_path)
values
  ('a0440000-0000-4000-8000-000000000101', 'a0440000-0000-4000-8000-000000000010', 'photo', 'A photo memory',
   current_date, 'a0440000-0000-4000-8000-000000000001',
   'a0440000-0000-4000-8000-000000000010/memories/a0440000-0000-4000-8000-000000000101.jpg'),
  ('a0440000-0000-4000-8000-000000000102', 'a0440000-0000-4000-8000-000000000020', 'photo', 'B photo memory',
   current_date, 'a0440000-0000-4000-8000-000000000002',
   'a0440000-0000-4000-8000-000000000020/memories/a0440000-0000-4000-8000-000000000102.jpg');

-- Existing objects remain readable by their own family, but the pilot does not
-- permit creating new memory objects from client sessions.
insert into storage.objects (bucket_id, name, owner, owner_id, metadata)
values (
  'family-media',
  'a0440000-0000-4000-8000-000000000020/memories/a0440000-0000-4000-8000-000000000102.jpg',
  'a0440000-0000-4000-8000-000000000002',
  'a0440000-0000-4000-8000-000000000002',
  '{"mimetype":"image/jpeg","size":123}'::jsonb
);

select ok(
  not exists (
    select 1 from pg_policies
    where schemaname = 'storage'
      and tablename = 'objects'
      and policyname = 'family_media_memory_insert'
  ),
  'MVP disables the family memory media upload policy'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', 'a0440000-0000-4000-8000-000000000001', true);

select throws_ok(
  $$insert into storage.objects (bucket_id, name, owner, owner_id, metadata)
    values ('family-media', 'a0440000-0000-4000-8000-000000000010/memories/a0440000-0000-4000-8000-000000000101.jpg',
      'a0440000-0000-4000-8000-000000000001', 'a0440000-0000-4000-8000-000000000001',
      '{"mimetype":"image/jpeg","size":123}'::jsonb)$$,
  '42501', 'new row violates row-level security policy for table "objects"',
  'a family member cannot upload memory media during the MVP'
);

select throws_ok(
  $$insert into storage.objects (bucket_id, name, owner, owner_id, metadata)
    values ('family-media', 'a0440000-0000-4000-8000-000000000020/memories/a0440000-0000-4000-8000-000000000102.jpg',
      'a0440000-0000-4000-8000-000000000001', 'a0440000-0000-4000-8000-000000000001',
      '{"mimetype":"image/jpeg","size":123}'::jsonb)$$,
  '42501', 'new row violates row-level security policy for table "objects"',
  'a family member cannot upload into another family memory path'
);

select is(
  (select count(*)::int from storage.objects where bucket_id = 'family-media'),
  0,
  'Family A cannot read Family B memory media'
);

select set_config('request.jwt.claim.sub', 'a0440000-0000-4000-8000-000000000002', true);
select is(
  (select count(*)::int from storage.objects where bucket_id = 'family-media'),
  1,
  'Family B can still read its own pre-existing memory object'
);

select set_config('storage.allow_delete_query', 'true', true);
select lives_ok(
  $$delete from storage.objects
    where bucket_id = 'family-media'
      and name = 'a0440000-0000-4000-8000-000000000020/memories/a0440000-0000-4000-8000-000000000102.jpg'$$,
  'the owner can delete their own pre-existing memory object'
);
select is(
  (select count(*)::int from storage.objects where bucket_id = 'family-media'),
  0,
  'the authorized memory object is removed'
);
select set_config('storage.allow_delete_query', 'false', true);

reset role;
select * from finish();
rollback;
