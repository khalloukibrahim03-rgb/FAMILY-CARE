-- A member can create a post and read it back in the same statement
-- (INSERT ... RETURNING), as the app does through PostgREST.
begin;
select plan(2);

insert into auth.users (id, email) values
  ('66666666-0000-0000-0000-000000000001', 'returning-owner@example.test');

select set_config('request.jwt.claims',
  '{"sub":"66666666-0000-0000-0000-000000000001","role":"authenticated"}', true);
set local role authenticated;

select lives_ok(
  $$ select public.create_family('Returning Family', 'UTC') $$,
  'owner creates a family'
);

select lives_ok(
  $$ with f as (select family_id from public.family_members where user_id = '66666666-0000-0000-0000-000000000001' limit 1)
     insert into public.family_posts (family_id, author_id, content)
     select family_id, '66666666-0000-0000-0000-000000000001', 'hello' from f
     returning id $$,
  'member inserts a post and reads the new row back via RETURNING'
);

select * from finish();
rollback;
