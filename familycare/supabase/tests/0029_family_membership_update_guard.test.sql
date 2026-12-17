begin;
select * from no_plan();

insert into auth.users (
  id, aud, role, email, encrypted_password,
  email_confirmed_at, created_at, updated_at
) values
  ('a0290000-0000-4000-8000-000000000001',
   'authenticated', 'authenticated', 'member-guard-owner@example.invalid',
   '', now(), now(), now()),
  ('a0290000-0000-4000-8000-000000000002',
   'authenticated', 'authenticated', 'member-guard-member@example.invalid',
   '', now(), now(), now());

insert into public.families (id, name)
values
  ('a0290000-0000-4000-8000-000000000010', 'Membership guard test'),
  ('a0290000-0000-4000-8000-000000000011', 'Other family');

insert into public.family_members (family_id, user_id, role)
values
  ('a0290000-0000-4000-8000-000000000010',
   'a0290000-0000-4000-8000-000000000001', 'owner'),
  ('a0290000-0000-4000-8000-000000000010',
   'a0290000-0000-4000-8000-000000000002', 'member');

set local role authenticated;
select set_config(
  'request.jwt.claim.sub',
  'a0290000-0000-4000-8000-000000000002',
  true
);
select set_config(
  'request.jwt.claims',
  '{"sub":"a0290000-0000-4000-8000-000000000002","role":"authenticated"}',
  true
);
select set_config('request.jwt.claim.role', 'authenticated', true);

select is(auth.role(), 'authenticated', 'membership guard tests run with authenticated JWT role');
select is(
  auth.uid(),
  'a0290000-0000-4000-8000-000000000002'::uuid,
  'membership guard tests use the expected member identity'
);

select throws_ok(
  $$update public.family_members set role = 'admin'
    where family_id = 'a0290000-0000-4000-8000-000000000010'
      and user_id = 'a0290000-0000-4000-8000-000000000002'$$,
  'P0001',
  'members may only change their display name',
  'a member cannot promote themselves to family admin'
);

select throws_ok(
  $$update public.family_members
    set permissions = '{"manageMedications":true,"manageAppointments":true}'::jsonb
    where family_id = 'a0290000-0000-4000-8000-000000000010'
      and user_id = 'a0290000-0000-4000-8000-000000000002'$$,
  'P0001',
  'members may only change their display name',
  'a member cannot grant themselves family permissions'
);

select throws_ok(
  $$update public.family_members
    set family_id = 'a0290000-0000-4000-8000-000000000011'
    where family_id = 'a0290000-0000-4000-8000-000000000010'
      and user_id = 'a0290000-0000-4000-8000-000000000002'$$,
  'P0001',
  'family membership identity is immutable',
  'a member cannot move their membership to another family'
);

select throws_ok(
  $$update public.family_members
    set user_id = 'a0290000-0000-4000-8000-000000000001'
    where family_id = 'a0290000-0000-4000-8000-000000000010'
      and user_id = 'a0290000-0000-4000-8000-000000000002'$$,
  'P0001',
  'family membership identity is immutable',
  'a member cannot rewrite the identity attached to a membership'
);

update public.family_members
set display_name = 'My family name'
where family_id = 'a0290000-0000-4000-8000-000000000010'
  and user_id = 'a0290000-0000-4000-8000-000000000002';

select is(
  (select display_name from public.family_members
   where family_id = 'a0290000-0000-4000-8000-000000000010'
     and user_id = 'a0290000-0000-4000-8000-000000000002'),
  'My family name',
  'a member can still update their own display name'
);

reset role;

set local role authenticated;
select set_config(
  'request.jwt.claim.sub',
  'a0290000-0000-4000-8000-000000000001',
  true
);
select set_config(
  'request.jwt.claims',
  '{"sub":"a0290000-0000-4000-8000-000000000001","role":"authenticated"}',
  true
);
select set_config('request.jwt.claim.role', 'authenticated', true);

update public.family_members
set role = 'admin',
    permissions = '{"manageMedications":true,"manageAppointments":true}'::jsonb
where family_id = 'a0290000-0000-4000-8000-000000000010'
  and user_id = 'a0290000-0000-4000-8000-000000000002';

select is(
  (select role::text from public.family_members
   where family_id = 'a0290000-0000-4000-8000-000000000010'
     and user_id = 'a0290000-0000-4000-8000-000000000002'),
  'admin',
  'a family owner can still manage member roles'
);

select is(
  (select permissions from public.family_members
   where family_id = 'a0290000-0000-4000-8000-000000000010'
     and user_id = 'a0290000-0000-4000-8000-000000000002'),
  '{"manageMedications":true,"manageAppointments":true}'::jsonb,
  'a family owner can still manage member permissions'
);

select * from finish();
rollback;
