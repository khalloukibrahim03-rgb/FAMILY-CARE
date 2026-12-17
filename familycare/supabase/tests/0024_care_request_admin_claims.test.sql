begin;
select * from no_plan();

insert into auth.users (
  id, aud, role, email, encrypted_password,
  email_confirmed_at, created_at, updated_at
) values
  ('a0240000-0000-4000-8000-000000000001',
   'authenticated', 'authenticated', 'care-owner@example.invalid',
   '', now(), now(), now()),
  ('a0240000-0000-4000-8000-000000000002',
   'authenticated', 'authenticated', 'care-member@example.invalid',
   '', now(), now(), now());

insert into public.families (id, name)
values ('a0240000-0000-4000-8000-000000000010', 'Care claim test');

insert into public.family_members (family_id, user_id, role)
values
  ('a0240000-0000-4000-8000-000000000010',
   'a0240000-0000-4000-8000-000000000001', 'owner'),
  ('a0240000-0000-4000-8000-000000000010',
   'a0240000-0000-4000-8000-000000000002', 'member');

insert into public.care_requests
  (id, family_id, requested_by, request_type, details)
values
  ('a0240000-0000-4000-8000-000000000101',
   'a0240000-0000-4000-8000-000000000010',
   'a0240000-0000-4000-8000-000000000001', 'general', 'Admin assignment'),
  ('a0240000-0000-4000-8000-000000000102',
   'a0240000-0000-4000-8000-000000000010',
   'a0240000-0000-4000-8000-000000000001', 'general', 'Member self-claim');

set local role authenticated;
select set_config(
  'request.jwt.claim.sub',
  'a0240000-0000-4000-8000-000000000001',
  true
);

select lives_ok(
  $$update public.care_requests
    set status = 'claimed',
        claimed_by = 'a0240000-0000-4000-8000-000000000002'
    where id = 'a0240000-0000-4000-8000-000000000101'$$,
  'family admin can assign an open request to another family member'
);

reset role;
set local role authenticated;
select set_config(
  'request.jwt.claim.sub',
  'a0240000-0000-4000-8000-000000000002',
  true
);

select throws_ok(
  $$update public.care_requests
    set status = 'claimed',
        claimed_by = 'a0240000-0000-4000-8000-000000000001'
    where id = 'a0240000-0000-4000-8000-000000000102'$$,
  'P0001',
  'cannot claim on behalf of another member',
  'a regular helper cannot claim a request for somebody else'
);

select lives_ok(
  $$update public.care_requests
    set status = 'claimed',
        claimed_by = 'a0240000-0000-4000-8000-000000000002'
    where id = 'a0240000-0000-4000-8000-000000000102'$$,
  'a regular helper can claim an open request for themself'
);

select * from finish();
rollback;
