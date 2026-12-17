-- Two families must never see or write each other's data.
begin;
select plan(14);

create function pg_temp.expect_fail(p_sql text) returns boolean
language plpgsql as $$
begin
  execute p_sql;
  return false;
exception when others then
  return true;
end;
$$;

insert into auth.users (id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at)
values
  ('b0010000-0000-4000-8000-00000000000a', 'authenticated', 'authenticated', 'iso-a@example.invalid', '', now(), now(), now()),
  ('b0010000-0000-4000-8000-00000000000b', 'authenticated', 'authenticated', 'iso-b@example.invalid', '', now(), now(), now());

insert into public.families (id, name) values
  ('b0010000-0000-4000-8000-0000000000a1', 'Family A'),
  ('b0010000-0000-4000-8000-0000000000b1', 'Family B');

insert into public.family_members (family_id, user_id, role) values
  ('b0010000-0000-4000-8000-0000000000a1', 'b0010000-0000-4000-8000-00000000000a', 'owner'),
  ('b0010000-0000-4000-8000-0000000000b1', 'b0010000-0000-4000-8000-00000000000b', 'owner');

insert into public.family_posts (id, family_id, author_id, content) values
  ('b0010000-0000-4000-8000-0000000000a2', 'b0010000-0000-4000-8000-0000000000a1', 'b0010000-0000-4000-8000-00000000000a', 'A private post'),
  ('b0010000-0000-4000-8000-0000000000b2', 'b0010000-0000-4000-8000-0000000000b1', 'b0010000-0000-4000-8000-00000000000b', 'B private post');

insert into public.care_requests (family_id, requested_by, request_type) values
  ('b0010000-0000-4000-8000-0000000000a1', 'b0010000-0000-4000-8000-00000000000a', 'call'),
  ('b0010000-0000-4000-8000-0000000000b1', 'b0010000-0000-4000-8000-00000000000b', 'call');

insert into public.notifications (recipient_id, family_id, type, title) values
  ('b0010000-0000-4000-8000-00000000000a', 'b0010000-0000-4000-8000-0000000000a1', 'system', 'A note'),
  ('b0010000-0000-4000-8000-00000000000b', 'b0010000-0000-4000-8000-0000000000b1', 'system', 'B note');

set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"b0010000-0000-4000-8000-00000000000a","role":"authenticated","email":"iso-a@example.invalid"}', true);

select is((select count(*)::int from public.family_posts), 1, 'A sees only its own family posts');
select is((select count(*)::int from public.family_posts where id = 'b0010000-0000-4000-8000-0000000000b2'), 0, 'A cannot read B post by id');
select is((select count(*)::int from public.care_requests where family_id = 'b0010000-0000-4000-8000-0000000000b1'), 0, 'A cannot read B help requests');
select is((select count(*)::int from public.notifications where recipient_id = 'b0010000-0000-4000-8000-00000000000b'), 0, 'A cannot read B notifications');
select is((select count(*)::int from public.family_members where family_id = 'b0010000-0000-4000-8000-0000000000b1'), 0, 'A cannot list B members');
select is((select count(*)::int from public.families where id = 'b0010000-0000-4000-8000-0000000000b1'), 0, 'A cannot read the B family row');

select ok(pg_temp.expect_fail($$insert into public.family_posts (family_id, author_id, content) values ('b0010000-0000-4000-8000-0000000000b1', 'b0010000-0000-4000-8000-00000000000a', 'intrusion')$$), 'A cannot post into B');
select ok(pg_temp.expect_fail($$insert into public.care_requests (family_id, requested_by, request_type) values ('b0010000-0000-4000-8000-0000000000b1', 'b0010000-0000-4000-8000-00000000000a', 'call')$$), 'A cannot open a request in B');
select ok(pg_temp.expect_fail($$insert into public.daily_checkins (family_id, user_id) values ('b0010000-0000-4000-8000-0000000000b1', 'b0010000-0000-4000-8000-00000000000a')$$), 'A cannot check in to B');
select ok(pg_temp.expect_fail($$insert into public.post_comments (post_id, family_id, author_id, content) values ('b0010000-0000-4000-8000-0000000000b2', 'b0010000-0000-4000-8000-0000000000b1', 'b0010000-0000-4000-8000-00000000000a', 'hi')$$), 'A cannot comment on a B post');
select ok(pg_temp.expect_fail($$select public.toggle_post_reaction('b0010000-0000-4000-8000-0000000000b2', 'like')$$), 'A cannot react to a B post');

with changed as (
  update public.family_posts set content = 'hacked'
  where id = 'b0010000-0000-4000-8000-0000000000b2' returning 1
)
select is((select count(*)::int from changed), 0, 'A cannot edit a B post');

with removed as (
  delete from public.family_posts
  where id = 'b0010000-0000-4000-8000-0000000000b2' returning 1
)
select is((select count(*)::int from removed), 0, 'A cannot delete a B post');

select ok(pg_temp.expect_fail($$update public.family_members set role = 'owner' where family_id = 'b0010000-0000-4000-8000-0000000000b1'$$) or
  (select count(*) = 0 from public.family_members where family_id = 'b0010000-0000-4000-8000-0000000000b1'), 'A cannot change B memberships');

select * from finish();
rollback;
