begin;
select * from no_plan();

insert into auth.users (
  id, aud, role, email, encrypted_password,
  email_confirmed_at, created_at, updated_at
) values
  ('a0200000-0000-4000-8000-000000000001',
   'authenticated', 'authenticated', 'owner-cascade-test@example.invalid',
   '', now(), now(), now()),
  ('a0200000-0000-4000-8000-000000000002',
   'authenticated', 'authenticated', 'owner-promotion-test@example.invalid',
   '', now(), now(), now()),
  ('a0200000-0000-4000-8000-000000000003',
   'authenticated', 'authenticated', 'member-promotion-test@example.invalid',
   '', now(), now(), now());

-- Verify an existing owner cannot be bypassed by promoting a second member.
insert into public.families (id, name)
values ('a0200000-0000-4000-8000-000000000020', 'Owner invariant test');

insert into public.family_members (family_id, user_id, role)
values
  ('a0200000-0000-4000-8000-000000000020',
   'a0200000-0000-4000-8000-000000000002', 'owner'),
  ('a0200000-0000-4000-8000-000000000020',
   'a0200000-0000-4000-8000-000000000003', 'member');

select throws_ok(
  $$update public.family_members set role = 'owner'
    where family_id = 'a0200000-0000-4000-8000-000000000020'
      and user_id = 'a0200000-0000-4000-8000-000000000003'$$,
  'P0001',
  'family already has an owner',
  'a second owner cannot be created by role promotion'
);

select throws_ok(
  $$update public.family_members
    set family_id = 'a0200000-0000-4000-8000-000000000010'
    where family_id = 'a0200000-0000-4000-8000-000000000020'
      and user_id = 'a0200000-0000-4000-8000-000000000003'$$,
  'P0001',
  'family membership identity is immutable',
  'membership cannot be moved across family boundaries'
);

select lives_ok(
  $$delete from public.families
    where id = 'a0200000-0000-4000-8000-000000000020'$$,
  'test family with owner and member can be deleted by cascade'
);

-- A separate owner-only family exercises the account-deletion flow.
insert into public.families (id, name)
values ('a0200000-0000-4000-8000-000000000010', 'Cascade test family');

insert into public.family_members (family_id, user_id, role)
values (
  'a0200000-0000-4000-8000-000000000010',
  'a0200000-0000-4000-8000-000000000001',
  'owner'
);

select throws_ok(
  $$delete from public.family_members
    where family_id = 'a0200000-0000-4000-8000-000000000010'
      and user_id = 'a0200000-0000-4000-8000-000000000001'$$,
  'P0001',
  'cannot remove the only owner',
  'direct removal of the only owner remains blocked'
);

select is(
  public.prepare_account_deletion('a0200000-0000-4000-8000-000000000001'),
  array['a0200000-0000-4000-8000-000000000010'::uuid],
  'preparing deletion marks and returns the empty owned family'
);

select ok(
  (select deletion_pending from public.families
   where id = 'a0200000-0000-4000-8000-000000000010'),
  'prepared family is marked pending'
);

set local role authenticated;
select set_config(
  'request.jwt.claim.sub',
  'a0200000-0000-4000-8000-000000000001',
  true
);
select lives_ok(
  'update public.families set deletion_pending = false where id = ''a0200000-0000-4000-8000-000000000010''',
  'a deletion-pending owner cannot clear the server-side lock through RLS'
);
reset role;

select ok(
  (select deletion_pending from public.families
   where id = 'a0200000-0000-4000-8000-000000000010'),
  'the family deletion lock remains set after the client update attempt'
);


select throws_ok(
  $$insert into public.family_members (family_id, user_id, role)
    values (
      'a0200000-0000-4000-8000-000000000010',
      'a0200000-0000-4000-8000-000000000003',
      'member'
    )$$,
  'P0001',
  'family_deletion_in_progress',
  'a new member cannot join after deletion preparation'
);

select lives_ok(
  'select public.finalize_account_deletion(''a0200000-0000-4000-8000-000000000001'')',
  'finalizing account deletion removes the eligible family and its owner membership'
);

select is(
  (select count(*)::int from public.family_members
   where family_id = 'a0200000-0000-4000-8000-000000000010'),
  0,
  'family deletion removes its owner membership'
);

select is(
  (select count(*)::int from public.families
   where id = 'a0200000-0000-4000-8000-000000000010'),
  0,
  'family deletion removes the family row'
);

select * from finish();
rollback;
