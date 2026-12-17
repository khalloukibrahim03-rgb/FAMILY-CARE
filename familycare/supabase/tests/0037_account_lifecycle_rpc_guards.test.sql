begin;
select plan(16);

select ok(
  not has_function_privilege('anon', 'public.create_family(text,text)', 'EXECUTE'),
  'anonymous users cannot execute create_family'
);
select ok(
  has_function_privilege('authenticated', 'public.create_family(text,text)', 'EXECUTE'),
  'authenticated users can execute create_family'
);
select ok(
  not has_function_privilege('anon', 'public.create_invitation(uuid,text,public.family_member_role)', 'EXECUTE'),
  'anonymous users cannot execute create_invitation'
);
select ok(
  has_function_privilege('authenticated', 'public.create_invitation(uuid,text,public.family_member_role)', 'EXECUTE'),
  'authenticated users can execute create_invitation'
);
select ok(
  not has_function_privilege('anon', 'public.accept_invitation(text)', 'EXECUTE'),
  'anonymous users cannot execute accept_invitation'
);
select ok(
  has_function_privilege('authenticated', 'public.accept_invitation(text)', 'EXECUTE'),
  'authenticated users can execute accept_invitation'
);
select ok(
  not has_function_privilege('anon', 'public.revoke_invitation(uuid)', 'EXECUTE'),
  'anonymous users cannot execute revoke_invitation'
);
select ok(
  has_function_privilege('authenticated', 'public.revoke_invitation(uuid)', 'EXECUTE'),
  'authenticated users can execute revoke_invitation'
);

select ok(pg_get_functiondef('public.create_family(text,text)'::regprocedure) like '%auth.uid() is null%', 'create_family explicitly requires an authenticated user');
select ok(pg_get_functiondef('public.create_invitation(uuid,text,public.family_member_role)'::regprocedure) like '%auth.uid() is null%', 'create_invitation explicitly requires an authenticated user');
select ok(pg_get_functiondef('public.accept_invitation(text)'::regprocedure) like '%auth.uid() is null%', 'accept_invitation explicitly requires an authenticated user');
select ok(pg_get_functiondef('public.revoke_invitation(uuid)'::regprocedure) like '%auth.uid() is null%', 'revoke_invitation explicitly requires an authenticated user');

select ok((select proconfig::text like '%search_path=pg_catalog, public, auth, extensions, app%' from pg_proc where oid='public.create_family(text,text)'::regprocedure), 'create_family uses a locked search_path');
select ok((select proconfig::text like '%search_path=pg_catalog, public, auth, extensions, app%' from pg_proc where oid='public.create_invitation(uuid,text,public.family_member_role)'::regprocedure), 'create_invitation uses a locked search_path');
select ok((select proconfig::text like '%search_path=pg_catalog, public, auth, extensions, app%' from pg_proc where oid='public.accept_invitation(text)'::regprocedure), 'accept_invitation uses a locked search_path');
select ok((select proconfig::text like '%search_path=pg_catalog, public, auth, extensions, app%' from pg_proc where oid='public.revoke_invitation(uuid)'::regprocedure), 'revoke_invitation uses a locked search_path');

select * from finish();
rollback;
