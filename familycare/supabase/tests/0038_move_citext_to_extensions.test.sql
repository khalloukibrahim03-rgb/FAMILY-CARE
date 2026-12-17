begin;
select plan(4);

select is(
  (select n.nspname::text from pg_extension e join pg_namespace n on n.oid=e.extnamespace where e.extname='citext'),
  'extensions',
  'citext extension is installed outside the exposed public schema'
);
select ok(
  to_regprocedure('public.create_invitation(uuid,text,public.family_member_role)') is not null,
  'invitation RPC accepts plain text email input'
);
select ok(
  to_regprocedure('public.create_invitation(uuid,extensions.citext,public.family_member_role)') is null,
  'extension-specific citext type is not part of the public RPC signature'
);
select ok(
  pg_get_functiondef('public.accept_invitation(text)'::regprocedure) like '%extensions.citext%'
  and pg_get_functiondef('public.accept_invitation(text)'::regprocedure) not like '%public.citext%',
  'invitation acceptance references citext in its new extension schema'
);

select * from finish();
rollback;
