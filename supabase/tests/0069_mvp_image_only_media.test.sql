begin;
select plan(5);

insert into auth.users (
  id, aud, role, email, encrypted_password,
  email_confirmed_at, created_at, updated_at
) values (
  'a0680000-0000-4000-8000-000000000001',
  'authenticated', 'authenticated', 'owner-068@example.invalid', '', now(), now(), now()
);

insert into public.families (id, name)
values ('a0680000-0000-4000-8000-000000000010', 'MVP image-only family');

insert into public.family_members (family_id, user_id, role)
values ('a0680000-0000-4000-8000-000000000010', 'a0680000-0000-4000-8000-000000000001', 'owner');

insert into public.family_posts (id, family_id, author_id, content)
values ('a0680000-0000-4000-8000-000000000020', 'a0680000-0000-4000-8000-000000000010', 'a0680000-0000-4000-8000-000000000001', 'Photo-only post');

select is(
  (select allowed_mime_types from storage.buckets where id = 'family-media'),
  array['image/jpeg', 'image/png', 'image/webp', 'image/heic']::text[],
  'family-media bucket accepts only image MIME types'
);
select ok(
  not exists (
    select 1 from pg_policies
    where schemaname = 'storage'
      and tablename = 'objects'
      and policyname = 'family_media_memory_insert'
  ),
  'memory storage insert policy is removed while Memories are outside the pilot'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', 'a0680000-0000-4000-8000-000000000001', true);

select throws_ok(
  $$insert into public.post_media (post_id, family_id, media_type, storage_path, mime_type)
    values ('a0680000-0000-4000-8000-000000000020', 'a0680000-0000-4000-8000-000000000010', 'video', 'a0680000-0000-4000-8000-000000000010/a0680000-0000-4000-8000-000000000020/clip.mp4', 'video/mp4')$$,
  '23514', 'post_media_mvp_image_only',
  'Council video metadata is rejected server-side'
);
select throws_ok(
  $$insert into public.post_media (post_id, family_id, media_type, storage_path, mime_type)
    values ('a0680000-0000-4000-8000-000000000020', 'a0680000-0000-4000-8000-000000000010', 'audio', 'a0680000-0000-4000-8000-000000000010/a0680000-0000-4000-8000-000000000020/voice.m4a', 'audio/m4a')$$,
  '23514', 'post_media_mvp_image_only',
  'Council voice metadata is rejected server-side'
);
select lives_ok(
  $$insert into public.post_media (post_id, family_id, media_type, storage_path, mime_type)
    values ('a0680000-0000-4000-8000-000000000020', 'a0680000-0000-4000-8000-000000000010', 'image', 'a0680000-0000-4000-8000-000000000010/a0680000-0000-4000-8000-000000000020/photo.jpg', 'image/jpeg')$$,
  'Council image metadata remains allowed'
);

reset role;
select * from finish();
rollback;
