begin;
select plan(4);

insert into auth.users (
  id, aud, role, email, encrypted_password,
  email_confirmed_at, created_at, updated_at
) values
  ('a0550000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'reaction-owner@example.invalid', '', now(), now(), now()),
  ('a0550000-0000-4000-8000-000000000002', 'authenticated', 'authenticated', 'reaction-member@example.invalid', '', now(), now(), now());

insert into public.families (id, name)
values ('a0550000-0000-4000-8000-000000000010', 'Reaction family');

insert into public.family_members (family_id, user_id, role)
values
 ('a0550000-0000-4000-8000-000000000010', 'a0550000-0000-4000-8000-000000000001', 'owner'),
 ('a0550000-0000-4000-8000-000000000010', 'a0550000-0000-4000-8000-000000000002', 'member');

insert into public.family_posts (id, family_id, author_id, content)
values (
 'a0550000-0000-4000-8000-000000000020',
 'a0550000-0000-4000-8000-000000000010',
 'a0550000-0000-4000-8000-000000000001',
 'Atomic reaction test'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', 'a0550000-0000-4000-8000-000000000002', true);

select is(
 public.toggle_post_reaction('a0550000-0000-4000-8000-000000000020', 'like'),
 true,
 'first toggle creates the reaction'
);

select is(
 public.toggle_post_reaction('a0550000-0000-4000-8000-000000000020', 'like'),
 false,
 'second toggle removes the reaction'
);

select set_config('request.jwt.claim.sub', '', true);
select throws_ok(
 $$select public.toggle_post_reaction('a0550000-0000-4000-8000-000000000020', 'like')$$,
 '42501',
 'authentication required',
 'an anonymous caller cannot toggle a reaction'
);

reset role;
select is(
 (select count(*)::int from public.post_reactions
  where post_id = 'a0550000-0000-4000-8000-000000000020'),
 0,
 'toggle sequence leaves no stale reaction row'
);

select * from finish();
rollback;
