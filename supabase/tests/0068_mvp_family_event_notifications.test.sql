begin;
select plan(10);

insert into auth.users (
  id, aud, role, email, encrypted_password,
  email_confirmed_at, created_at, updated_at
) values
  ('a0670000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'owner-067@example.invalid', '', now(), now(), now()),
  ('a0670000-0000-4000-8000-000000000002', 'authenticated', 'authenticated', 'admin-067@example.invalid', '', now(), now(), now()),
  ('a0670000-0000-4000-8000-000000000003', 'authenticated', 'authenticated', 'restricted-067@example.invalid', '', now(), now(), now()),
  ('a0670000-0000-4000-8000-000000000004', 'authenticated', 'authenticated', 'member-067@example.invalid', '', now(), now(), now());

insert into public.families (id, name)
values ('a0670000-0000-4000-8000-000000000010', 'MVP notifications family');

insert into public.family_members (family_id, user_id, role, permissions)
values
  ('a0670000-0000-4000-8000-000000000010', 'a0670000-0000-4000-8000-000000000001', 'owner', '{"viewCheckins":true,"viewRequests":true}'),
  ('a0670000-0000-4000-8000-000000000010', 'a0670000-0000-4000-8000-000000000002', 'admin', '{"viewCheckins":true,"viewRequests":true}'),
  ('a0670000-0000-4000-8000-000000000010', 'a0670000-0000-4000-8000-000000000003', 'member', '{"viewCheckins":false,"viewRequests":false}'),
  ('a0670000-0000-4000-8000-000000000010', 'a0670000-0000-4000-8000-000000000004', 'member', '{"viewCheckins":true,"viewRequests":true}');

set local role authenticated;
select set_config('request.jwt.claim.sub', 'a0670000-0000-4000-8000-000000000001', true);

insert into public.daily_checkins (family_id, user_id)
values ('a0670000-0000-4000-8000-000000000010', 'a0670000-0000-4000-8000-000000000001');

insert into public.care_requests (family_id, requested_by, request_type, details)
values ('a0670000-0000-4000-8000-000000000010', 'a0670000-0000-4000-8000-000000000001', 'general', 'Need a call');

insert into public.family_posts (id, family_id, author_id, content, visibility)
values
  ('a0670000-0000-4000-8000-000000000020', 'a0670000-0000-4000-8000-000000000010', 'a0670000-0000-4000-8000-000000000001', 'Family post', 'family'),
  ('a0670000-0000-4000-8000-000000000021', 'a0670000-0000-4000-8000-000000000010', 'a0670000-0000-4000-8000-000000000001', 'Admin post', 'admins');

select set_config('request.jwt.claim.sub', 'a0670000-0000-4000-8000-000000000002', true);
insert into public.post_comments (post_id, family_id, author_id, content)
values ('a0670000-0000-4000-8000-000000000020', 'a0670000-0000-4000-8000-000000000010', 'a0670000-0000-4000-8000-000000000002', 'Nice update');
insert into public.post_reactions (post_id, user_id, reaction)
values ('a0670000-0000-4000-8000-000000000020', 'a0670000-0000-4000-8000-000000000002', 'like');

-- A member authors a post, then leaves. Later interactions must not send
-- notifications to that former member.
select set_config('request.jwt.claim.sub', 'a0670000-0000-4000-8000-000000000004', true);
insert into public.family_posts (id, family_id, author_id, content, visibility)
values ('a0670000-0000-4000-8000-000000000022', 'a0670000-0000-4000-8000-000000000010', 'a0670000-0000-4000-8000-000000000004', 'Former member post', 'family');

select set_config('request.jwt.claim.sub', 'a0670000-0000-4000-8000-000000000001', true);
delete from public.family_members
where family_id = 'a0670000-0000-4000-8000-000000000010'
  and user_id = 'a0670000-0000-4000-8000-000000000004';

select set_config('request.jwt.claim.sub', 'a0670000-0000-4000-8000-000000000002', true);
insert into public.post_comments (post_id, family_id, author_id, content)
values ('a0670000-0000-4000-8000-000000000022', 'a0670000-0000-4000-8000-000000000010', 'a0670000-0000-4000-8000-000000000002', 'Reply after departure');
insert into public.post_reactions (post_id, user_id, reaction)
values ('a0670000-0000-4000-8000-000000000022', 'a0670000-0000-4000-8000-000000000002', 'love');

reset role;

select is((select count(*)::int from public.notifications where type = 'checkin_received'), 2,
  'check-in creates inbox items only for members allowed to view check-ins');
select is((select count(*)::int from public.notifications where recipient_id = 'a0670000-0000-4000-8000-000000000003' and type = 'checkin_received'), 0,
  'check-in does not notify a member without view permission');
select is((select count(*)::int from public.notifications where type = 'care_request'), 2,
  'help request creates inbox items only for members allowed to view requests');
select is((select count(*)::int from public.notifications where recipient_id = 'a0670000-0000-4000-8000-000000000003' and type = 'care_request'), 0,
  'help request does not notify a member without view permission');
select is((select count(*)::int from public.notifications where data->>'post_id' = 'a0670000-0000-4000-8000-000000000020' and title = 'A new family post'), 3,
  'family post notifies all other family members');
select is((select count(*)::int from public.notifications where data->>'post_id' = 'a0670000-0000-4000-8000-000000000021' and title = 'A new family post'), 1,
  'admin-only post notifies only the other admin');
select is((select count(*)::int from public.notifications where recipient_id = 'a0670000-0000-4000-8000-000000000001' and title = 'A family member commented on your post'), 1,
  'comment notifies the post author while they remain a family member');
select is((select count(*)::int from public.notifications where recipient_id = 'a0670000-0000-4000-8000-000000000001' and title = 'A family member reacted to your post'), 1,
  'reaction notifies the post author while they remain a family member');
select is((select count(*)::int from public.notifications where recipient_id = 'a0670000-0000-4000-8000-000000000004' and title = 'A family member commented on your post'), 0,
  'former family member does not receive new comment notifications');
select is((select count(*)::int from public.notifications where recipient_id = 'a0670000-0000-4000-8000-000000000004' and title = 'A family member reacted to your post'), 0,
  'former family member does not receive new reaction notifications');

select * from finish();
rollback;
