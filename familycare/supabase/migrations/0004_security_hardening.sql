-- FamilyCare baseline, part 4 of 4.
-- Derived from the proven FAMILY CARE OS schema, keeping only: profiles, families,
-- members and invitations, the family group (posts, media, comments, reactions),
-- daily check-ins, help requests, in-app notifications, audit and account lifecycle.

-- 0057_care_request_resolution_timestamp.sql
-- A non-admin requester/claimer may resolve an eligible request, but the
-- resolution timestamp is authoritative server data, not client input.

create or replace function app.care_requests_guard_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_can_claim boolean;
begin
  if new.family_id is distinct from old.family_id then
    raise exception 'family_id is immutable on care_requests';
  end if;

  if app.is_family_admin(new.family_id) or app.is_platform_admin() then
    return new;
  end if;

  if new.requested_by is distinct from old.requested_by
     or new.request_type is distinct from old.request_type
     or new.details is distinct from old.details
     or new.created_at is distinct from old.created_at then
    raise exception 'only family admins can change request content';
  end if;

  if old.status in ('resolved', 'cancelled') then
    raise exception 'request is already %; only admins can reopen it', old.status;
  end if;

  if new.claimed_by is distinct from old.claimed_by then
    if old.claimed_by is not null then
      raise exception 'request is already claimed';
    end if;
    if new.claimed_by is null then
      raise exception 'set status instead of clearing a claim';
    end if;
    if new.claimed_by <> v_uid then
      raise exception 'cannot claim on behalf of another member';
    end if;
    v_can_claim := app.member_has_permission(new.family_id, 'viewRequests');
    if not (v_can_claim or new.requested_by = v_uid) then
      raise exception 'missing viewRequests permission to claim';
    end if;
    if new.status <> 'claimed' then
      raise exception 'claiming must set status to claimed';
    end if;
  end if;

  if new.status <> old.status then
    if old.status = 'open' and new.status = 'claimed' then
      -- Claiming is not resolution; preserve the original resolution value.
      new.resolved_at := old.resolved_at;
    elsif old.status in ('open', 'claimed') and new.status = 'resolved' then
      if old.claimed_by = v_uid or old.requested_by = v_uid then
        -- Always use the database clock; never trust a client timestamp.
        new.resolved_at := pg_catalog.now();
      else
        raise exception 'only the claimer or the requester can resolve';
      end if;
    elsif new.status = 'cancelled' then
      if old.requested_by <> v_uid then
        raise exception 'only the requester can cancel a request';
      end if;
      -- Cancellation must not create a misleading resolution timestamp.
      new.resolved_at := old.resolved_at;
    else
      raise exception 'status transition % -> % is not allowed here',
        old.status, new.status;
    end if;
  else
    if new.claimed_by is distinct from old.claimed_by
       or new.resolved_at is distinct from old.resolved_at then
      raise exception 'claimed_by / resolved_at need a status change';
    end if;
  end if;

  return new;
end;
$$;

-- 0059_rls_initplan_optimization.sql
-- Wrap stable JWT helper calls in public and Storage RLS policies in scalar
-- subqueries so PostgreSQL can cache them as initplans instead of re-evaluating
-- them for every row. Preserve policy metadata and fail closed if any policy
-- is lost or changed beyond its USING / WITH CHECK expressions.

do $migration$
declare
  policy_row record;
  policy_roles text;
  policy_qual text;
  policy_check text;
  create_sql text;
begin
  -- Snapshot every policy's identity and non-expression metadata in scope.
  create temporary table _0059_policy_metadata on commit drop as
  select schemaname, tablename, policyname, roles, cmd, permissive
  from pg_catalog.pg_policies
  where schemaname in ('public', 'storage');

  for policy_row in
    select schemaname, tablename, policyname, roles, cmd, permissive, qual, with_check
    from pg_catalog.pg_policies
    where schemaname in ('public', 'storage')
      and (
        coalesce(qual, '') ~* 'auth\.(uid|email|role)\s*\('
        or coalesce(with_check, '') ~* 'auth\.(uid|email|role)\s*\('
      )
  loop
    policy_roles := pg_catalog.array_to_string(policy_row.roles, ', ');

    -- Use the same whitespace-tolerant grammar as the selector. The capture
    -- group preserves the helper name while normalizing its call to initplan
    -- form. PostgreSQL's pg_policies output uses lowercase auth helper names.
    policy_qual := case
      when policy_row.qual is null then null
      else pg_catalog.regexp_replace(
        policy_row.qual,
        'auth\.(uid|email|role)[[:space:]]*\([[:space:]]*\)',
        '(select auth.\1())',
        'gi'
      )
    end;
    policy_check := case
      when policy_row.with_check is null then null
      else pg_catalog.regexp_replace(
        policy_row.with_check,
        'auth\.(uid|email|role)[[:space:]]*\([[:space:]]*\)',
        '(select auth.\1())',
        'gi'
      )
    end;

    execute pg_catalog.format(
      'drop policy %I on %I.%I',
      policy_row.policyname,
      policy_row.schemaname,
      policy_row.tablename
    );

    create_sql := pg_catalog.format(
      'create policy %I on %I.%I as %s for %s to %s',
      policy_row.policyname,
      policy_row.schemaname,
      policy_row.tablename,
      policy_row.permissive,
      policy_row.cmd,
      policy_roles
    );
    if policy_qual is not null then
      create_sql := create_sql || pg_catalog.format(' using (%s)', policy_qual);
    end if;
    if policy_check is not null then
      create_sql := create_sql || pg_catalog.format(' with check (%s)', policy_check);
    end if;

    execute create_sql;
  end loop;

  -- Fail the migration if any policy was lost or its identity / role / command /
  -- permissive mode changed. The only intended changes are the helper wrappers
  -- inside USING and WITH CHECK expressions.
  if exists (
    (
      select schemaname, tablename, policyname, roles, cmd, permissive
      from _0059_policy_metadata
      except
      select schemaname, tablename, policyname, roles, cmd, permissive
      from pg_catalog.pg_policies
      where schemaname in ('public', 'storage')
    )
    union all
    (
      select schemaname, tablename, policyname, roles, cmd, permissive
      from pg_catalog.pg_policies
      where schemaname in ('public', 'storage')
      except
      select schemaname, tablename, policyname, roles, cmd, permissive
      from _0059_policy_metadata
    )
  ) then
    raise exception '0059 changed RLS policy metadata or policy count';
  end if;

  -- Strip canonical wrappers before checking for remaining direct helper calls.
  -- This catches a policy expression that mixes wrapped and unwrapped calls.
  if exists (
    select 1
    from pg_catalog.pg_policies
    where schemaname in ('public', 'storage')
      and (
        pg_catalog.regexp_replace(
          coalesce(qual, ''),
          '\([[:space:]]*select[[:space:]]+auth\.(uid|email|role)[[:space:]]*\([[:space:]]*\)([[:space:]]+as[[:space:]]+[a-z_][a-z0-9_]*)?[[:space:]]*\)',
          '',
          'gi'
        ) ~* 'auth\.(uid|email|role)[[:space:]]*\('
        or pg_catalog.regexp_replace(
          coalesce(with_check, ''),
          '\([[:space:]]*select[[:space:]]+auth\.(uid|email|role)[[:space:]]*\([[:space:]]*\)([[:space:]]+as[[:space:]]+[a-z_][a-z0-9_]*)?[[:space:]]*\)',
          '',
          'gi'
        ) ~* 'auth\.(uid|email|role)[[:space:]]*\('
      )
  ) then
    raise exception '0059 left an unwrapped JWT helper call in a public or Storage RLS policy';
  end if;
end
$migration$;

-- 0066_family_posts_author_select_returning.sql
-- INSERT ... RETURNING (what PostgREST's insert().select() issues) evaluates the
-- SELECT policy against the new row. app.can_view_post() is a STABLE function
-- that re-reads family_posts by id with the statement snapshot, so it cannot see
-- the row being inserted and the whole insert failed with an RLS violation.
-- Authors can always view their own posts (same rule as the function's last
-- branch), so add that check directly on the row to the SELECT policy.

drop policy if exists posts_select on public.family_posts;

create policy posts_select on public.family_posts
  for select using (
    author_id = (select auth.uid())
    or app.can_view_post(id)
  );

-- Every new auth user gets a profile.
revoke all on function public.handle_new_user() from public, anon, authenticated;

drop trigger if exists on_auth_user_created on auth.users;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
