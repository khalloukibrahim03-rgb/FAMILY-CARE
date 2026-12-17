begin;
select plan(7);

insert into auth.users (
  id, aud, role, email, encrypted_password,
  email_confirmed_at, created_at, updated_at
) values
 ('a0570000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'resolution-owner@example.invalid', '', now(), now(), now()),
 ('a0570000-0000-4000-8000-000000000002', 'authenticated', 'authenticated', 'resolution-member@example.invalid', '', now(), now(), now());

insert into public.families (id, name)
values ('a0570000-0000-4000-8000-000000000010', 'Resolution timestamp family');

insert into public.family_members (family_id, user_id, role)
values
 ('a0570000-0000-4000-8000-000000000010', 'a0570000-0000-4000-8000-000000000001', 'owner'),
 ('a0570000-0000-4000-8000-000000000010', 'a0570000-0000-4000-8000-000000000002', 'member');

insert into public.care_requests
 (id, family_id, requested_by, request_type, details)
values
 ('a0570000-0000-4000-8000-000000000020',
  'a0570000-0000-4000-8000-000000000010',
  'a0570000-0000-4000-8000-000000000002',
  'general', 'Resolve timestamp test'),
 ('a0570000-0000-4000-8000-000000000021',
  'a0570000-0000-4000-8000-000000000010',
  'a0570000-0000-4000-8000-000000000002',
  'general', 'Claim timestamp test'),
 ('a0570000-0000-4000-8000-000000000022',
  'a0570000-0000-4000-8000-000000000010',
  'a0570000-0000-4000-8000-000000000002',
  'general', 'Cancel timestamp test');

set local role authenticated;
select set_config('request.jwt.claim.sub', 'a0570000-0000-4000-8000-000000000002', true);

select lives_ok(
 $cmd$update public.care_requests
   set status = 'resolved', resolved_at = '2099-01-01T00:00:00Z'
   where id = 'a0570000-0000-4000-8000-000000000020'$cmd$,
 'the requester can resolve their own open request'
);

select ok(
 (select resolved_at <= now()
         and resolved_at > now() - interval '1 minute'
  from public.care_requests
  where id = 'a0570000-0000-4000-8000-000000000020'),
 'the server replaces the forged future resolution timestamp'
);

select throws_ok(
 $cmd$update public.care_requests
   set resolved_at = '2099-01-01T00:00:00Z'
   where id = 'a0570000-0000-4000-8000-000000000020'$cmd$,
 'P0001',
 'request is already resolved; only admins can reopen it',
 'a non-admin cannot alter a terminal request timestamp'
);

select lives_ok(
 $cmd$update public.care_requests
   set status = 'claimed', claimed_by = 'a0570000-0000-4000-8000-000000000002',
       resolved_at = '2099-01-01T00:00:00Z'
   where id = 'a0570000-0000-4000-8000-000000000021'$cmd$,
 'the requester can claim their own request without forging a resolution time'
);

select ok(
 (select resolved_at is null from public.care_requests
  where id = 'a0570000-0000-4000-8000-000000000021'),
 'claiming does not populate resolved_at'
);

select lives_ok(
 $cmd$update public.care_requests
   set status = 'cancelled', resolved_at = '2099-01-01T00:00:00Z'
   where id = 'a0570000-0000-4000-8000-000000000022'$cmd$,
 'the requester can cancel their own request'
);

select ok(
 (select resolved_at is null from public.care_requests
  where id = 'a0570000-0000-4000-8000-000000000022'),
 'cancellation does not populate resolved_at'
);

select * from finish();
rollback;
