begin;
select plan(3);

insert into auth.users (
  id, aud, role, email, encrypted_password,
  email_confirmed_at, created_at, updated_at
) values
 ('a0560000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'checkin-one@example.invalid', '', now(), now(), now()),
 ('a0560000-0000-4000-8000-000000000002', 'authenticated', 'authenticated', 'checkin-two@example.invalid', '', now(), now(), now());

insert into public.families (id, name)
values ('a0560000-0000-4000-8000-000000000010', 'Check-in integrity family');

insert into public.family_members (family_id, user_id, role)
values
 ('a0560000-0000-4000-8000-000000000010', 'a0560000-0000-4000-8000-000000000001', 'owner'),
 ('a0560000-0000-4000-8000-000000000010', 'a0560000-0000-4000-8000-000000000002', 'member');

set local role authenticated;
select set_config('request.jwt.claim.sub', 'a0560000-0000-4000-8000-000000000001', true);

select lives_ok(
 $$insert into public.daily_checkins (family_id, user_id, checked_in_at, source)
   values ('a0560000-0000-4000-8000-000000000010',
           'a0560000-0000-4000-8000-000000000001',
           now() - interval '3 days', 'app')$$,
 'a member can create their own check-in'
);

select throws_ok(
 $$insert into public.daily_checkins (family_id, user_id)
   values ('a0560000-0000-4000-8000-000000000010',
           'a0560000-0000-4000-8000-000000000002')$$,
 '42501',
 'check-in user must match the authenticated user',
 'a member cannot create a check-in on behalf of another member'
);

reset role;
select ok(
 (select checked_in_at > now() - interval '1 minute'
         and checked_in_at <= now()
  from public.daily_checkins
  where user_id = 'a0560000-0000-4000-8000-000000000001'),
 'the database replaces a forged timestamp with the server time'
);

select * from finish();
rollback;
