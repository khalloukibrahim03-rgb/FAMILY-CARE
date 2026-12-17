begin;
select plan(2);

insert into auth.users (
  id, aud, role, email, encrypted_password,
  email_confirmed_at, created_at, updated_at
) values
  ('a0490000-0000-4000-8000-000000000001',
   'authenticated', 'authenticated', 'email-owner@example.invalid',
   '', now(), now(), now()),
  ('a0490000-0000-4000-8000-000000000002',
   'authenticated', 'authenticated', 'claim-omitted@example.invalid',
   '', now(), now(), now());

insert into public.families (id, name)
values ('a0490000-0000-4000-8000-000000000010', 'Invitation email claim test');

insert into public.family_members (family_id, user_id, role)
values (
  'a0490000-0000-4000-8000-000000000010',
  'a0490000-0000-4000-8000-000000000001',
  'owner'
);

set local role authenticated;
select set_config(
  'request.jwt.claim.sub',
  'a0490000-0000-4000-8000-000000000001',
  true
);
select set_config(
  'request.jwt.claim.email',
  'email-owner@example.invalid',
  true
);
select set_config(
  'request.jwt.claims',
  '{"sub":"a0490000-0000-4000-8000-000000000001","email":"email-owner@example.invalid"}',
  true
);
select set_config(
  'test.invite_token',
  public.create_invitation(
    'a0490000-0000-4000-8000-000000000010',
    'intended-recipient@example.invalid',
    'member'
  ),
  true
);

reset role;
set local role authenticated;
select set_config(
  'request.jwt.claim.sub',
  'a0490000-0000-4000-8000-000000000002',
  true
);
select set_config(
  'request.jwt.claims',
  '{"sub":"a0490000-0000-4000-8000-000000000002"}',
  true
);

select throws_ok(
  $cmd$select public.accept_invitation(current_setting('test.invite_token'))$cmd$,
  'P0001',
  'this invitation was sent to another email address',
  'an authenticated user without an email claim cannot accept an email invitation'
);

reset role;
select is(
  (select status from public.family_invitations
   where email = 'intended-recipient@example.invalid'),
  'pending',
  'the invitation remains pending after a mismatched or missing email claim'
);

select * from finish();
rollback;
