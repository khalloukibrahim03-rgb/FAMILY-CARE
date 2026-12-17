begin;
select * from no_plan();

select ok(
  not has_function_privilege(
    'anon',
    'public.create_invitation(uuid,text,public.family_member_role)',
    'EXECUTE'
  ),
  'anonymous users cannot execute invitation creation'
);
select ok(
  not has_function_privilege(
    'anon',
    'public.accept_invitation(text)',
    'EXECUTE'
  ),
  'anonymous users cannot execute invitation acceptance'
);

insert into auth.users (
  id, aud, role, email, encrypted_password,
  email_confirmed_at, created_at, updated_at
) values
  ('a0280000-0000-4000-8000-000000000001',
   'authenticated', 'authenticated', 'invite-owner@example.invalid',
   '', now(), now(), now()),
  ('a0280000-0000-4000-8000-000000000002',
   'authenticated', 'authenticated', 'existing-admin@example.invalid',
   '', now(), now(), now()),
  ('a0280000-0000-4000-8000-000000000003',
   'authenticated', 'authenticated', 'new-invitee@example.invalid',
   '', now(), now(), now());

insert into public.families (id, name)
values ('a0280000-0000-4000-8000-000000000010', 'Invitation integrity test');

insert into public.family_members (family_id, user_id, role)
values (
  'a0280000-0000-4000-8000-000000000010',
  'a0280000-0000-4000-8000-000000000001',
  'owner'
);

set local role authenticated;
select set_config(
  'request.jwt.claim.sub',
  'a0280000-0000-4000-8000-000000000001',
  true
);
select set_config(
  'request.jwt.claim.email',
  'invite-owner@example.invalid',
  true
);
select set_config(
  'request.jwt.claims',
  '{"sub":"a0280000-0000-4000-8000-000000000001","email":"invite-owner@example.invalid"}',
  true
);

select set_config(
  'test.invite_admin',
  public.create_invitation(
    'a0280000-0000-4000-8000-000000000010',
    'existing-admin@example.invalid',
    'member'
  ),
  true
);
select set_config(
  'test.invite_new',
  public.create_invitation(
    'a0280000-0000-4000-8000-000000000010',
    'new-invitee@example.invalid',
    'member'
  ),
  true
);

select throws_ok(
  $cmd$select public.create_invitation(
    'a0280000-0000-4000-8000-000000000010',
    'invite-owner@example.invalid',
    'member'
  )$cmd$,
  'P0001',
  'user is already a family member',
  'an existing member cannot receive a duplicate invitation'
);

reset role;

-- Simulate the user being added by an authorized admin after the invite was
-- created but before they click the invitation link.
insert into public.family_members (family_id, user_id, role)
values (
  'a0280000-0000-4000-8000-000000000010',
  'a0280000-0000-4000-8000-000000000002',
  'admin'
);

set local role authenticated;
select set_config(
  'request.jwt.claim.sub',
  'a0280000-0000-4000-8000-000000000002',
  true
);
select set_config(
  'request.jwt.claim.email',
  'existing-admin@example.invalid',
  true
);
select set_config(
  'request.jwt.claims',
  '{"sub":"a0280000-0000-4000-8000-000000000002","email":"existing-admin@example.invalid"}',
  true
);

select is(
  public.accept_invitation(current_setting('test.invite_admin')),
  'a0280000-0000-4000-8000-000000000010'::uuid,
  'an existing member can complete a pending invitation without role changes'
);

reset role;

select is(
  (select role::text from public.family_members
   where family_id = 'a0280000-0000-4000-8000-000000000010'
     and user_id = 'a0280000-0000-4000-8000-000000000002'),
  'admin',
  'accepting an old invitation cannot demote an existing family admin'
);

set local role authenticated;
select set_config(
  'request.jwt.claim.sub',
  'a0280000-0000-4000-8000-000000000003',
  true
);
select set_config(
  'request.jwt.claim.email',
  'new-invitee@example.invalid',
  true
);
select set_config(
  'request.jwt.claims',
  '{"sub":"a0280000-0000-4000-8000-000000000003","email":"new-invitee@example.invalid"}',
  true
);

select is(
  public.accept_invitation(current_setting('test.invite_new')),
  'a0280000-0000-4000-8000-000000000010'::uuid,
  'a new invitee can accept their invitation'
);

reset role;

select is(
  (select role::text from public.family_members
   where family_id = 'a0280000-0000-4000-8000-000000000010'
     and user_id = 'a0280000-0000-4000-8000-000000000003'),
  'member',
  'new invitees receive the role assigned by the family admin'
);

select is(
  (select status from public.family_invitations
   where email = 'existing-admin@example.invalid'),
  'accepted',
  'the existing member invitation is marked accepted'
);

select is(
  (select status from public.family_invitations
   where email = 'new-invitee@example.invalid'),
  'accepted',
  'the new member invitation is marked accepted'
);

select * from finish();
rollback;
