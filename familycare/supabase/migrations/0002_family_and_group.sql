-- FamilyCare baseline, part 2 of 4.
-- Derived from the proven FAMILY CARE OS schema, keeping only: profiles, families,
-- members and invitations, the family group (posts, media, comments, reactions),
-- daily check-ins, help requests, in-app notifications, audit and account lifecycle.

create policy requests_update on public.care_requests
  for update to authenticated
  using (
    app.is_family_admin(family_id)
    or requested_by = auth.uid()
    or claimed_by = auth.uid()
    or (
      app.is_family_member(family_id)
      and claimed_by is null
      and app.member_has_permission(family_id, 'viewRequests')
    )
  )
  with check (
    app.is_family_admin(family_id)
    or requested_by = auth.uid()
    or claimed_by = auth.uid()
    or (
      app.is_family_member(family_id)
      and claimed_by is null
      and app.member_has_permission(family_id, 'viewRequests')
    )
  );

-- 0018_request_guard.sql — field-level guard for care_requests updates.
-- Row-level security (0005 + 0017) decides WHICH rows a member may touch;
-- it cannot decide WHICH COLUMNS they may change. This trigger completes
-- the picture:
--   * family_id is immutable for everyone — every permission check is
--     anchored on the request's family, so moving a row between families
--     would bypass RLS entirely.
--   * non-admins may only change the coordination fields (status,
--     claimed_by, resolved_at); request content is admin-only.
--   * a claim must take an UNCLAIMED request, by the actor themself, with
--     the viewRequests permission (or by the requester).
--   * status transitions are a one-way ladder: open → claimed → resolved /
--     cancelled; terminal states stay terminal for non-admins.
-- Admins (owner/admin role) keep full control for support and fixes.

create or replace function app.care_requests_guard_update()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  v_uid  uuid := auth.uid();
  v_can_claim boolean;
begin
  -- everyone: the family anchor can never move
  if new.family_id is distinct from old.family_id then
    raise exception 'family_id is immutable on care_requests';
  end if;

  -- admins manage freely (audit trail keeps the history)
  if app.is_family_admin(new.family_id) or app.is_platform_admin() then
    return new;
  end if;

  -- non-admins: content fields are protected
  if new.requested_by  is distinct from old.requested_by
     or new.request_type is distinct from old.request_type
     or new.details      is distinct from old.details
     or new.created_at   is distinct from old.created_at then
    raise exception 'only family admins can change request content';
  end if;

  -- terminal states are immutable for non-admins
  if old.status in ('resolved', 'cancelled') then
    raise exception 'request is already %; only admins can reopen it', old.status;
  end if;

  -- claim rules: only from an unclaimed row, for yourself, with permission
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

  -- status ladder for non-admins
  if new.status <> old.status then
    if old.status = 'open' and new.status = 'claimed' then
      -- claim path; claimed_by rules above already validated it
      null;
    elsif old.status in ('open', 'claimed') and new.status = 'resolved' then
      if old.claimed_by = v_uid or old.requested_by = v_uid then
        new.resolved_at := coalesce(new.resolved_at, now());
      else
        raise exception 'only the claimer or the requester can resolve';
      end if;
    elsif new.status = 'cancelled' then
      if old.requested_by <> v_uid then
        raise exception 'only the requester can cancel a request';
      end if;
    else
      raise exception 'status transition % -> % is not allowed here',
        old.status, new.status;
    end if;
  else
    -- status unchanged: coordination fields must not drift silently
    if new.claimed_by is distinct from old.claimed_by
       or new.resolved_at is distinct from old.resolved_at then
      raise exception 'claimed_by / resolved_at need a status change';
    end if;
  end if;

  return new;
end;
$$;

create trigger care_requests_guard_update
  before update on public.care_requests
  for each row execute function app.care_requests_guard_update();

-- 0019_security_hardening.sql
-- Focused, retry-safe hardening before the broader security suite is merged.
-- This migration is additive and is not applied to hosted Supabase automatically.

-- 1. A care request cannot become claimed without naming the authenticated claimer.
create or replace function app.require_claimant_for_claim()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if old.status = 'open' and new.status = 'claimed' then
    if old.claimed_by is not null then
      raise exception 'request is already claimed';
    end if;
    if new.claimed_by is null then
      raise exception 'claiming requires claimed_by';
    end if;
    if new.claimed_by <> auth.uid() then
      raise exception 'cannot claim on behalf of another member';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists care_requests_claimant_guard on public.care_requests;

create trigger care_requests_claimant_guard
  before update on public.care_requests
  for each row execute function app.require_claimant_for_claim();

-- 2. The notification primary key is immutable; recipients may only mark read.
create or replace function app.prevent_notification_id_change()
returns trigger
language plpgsql
set search_path = public
as $function$
begin
  if new.id is distinct from old.id then
    raise exception 'id is immutable on notifications' using errcode = '23514';
  end if;
  return new;
end;
$function$;

drop trigger if exists notifications_id_immutable on public.notifications;

create trigger notifications_id_immutable
  before update on public.notifications
  for each row execute function app.prevent_notification_id_change();

-- 4. Account deletion is two-phase. Preparing validates ownership and returns
-- family storage prefixes without deleting database rows. The Edge Function
-- must purge those prefixes successfully before calling finalize.
create or replace function public.prepare_account_deletion(p_user uuid)
returns uuid[]
language plpgsql
security definer
set search_path = public
as $$
declare
  r record;
  v_families uuid[] := '{}';
begin
  for r in
    select family_id
    from public.family_members
    where user_id = p_user and role = 'owner'
    order by family_id
  loop
    if exists (
      select 1 from public.family_members
      where family_id = r.family_id and user_id <> p_user
    ) then
      raise exception 'ownership_transfer_required' using detail = r.family_id::text;
    end if;
    v_families := v_families || r.family_id;
  end loop;
  return v_families;
end;
$$;

create or replace function public.finalize_account_deletion(p_user uuid)
returns uuid[]
language plpgsql
security definer
set search_path = public
as $$
declare
  r record;
  v_families uuid[] := '{}';
begin
  for r in
    select f.id as family_id
    from public.families f
    join public.family_members fm on fm.family_id = f.id
    where fm.user_id = p_user and fm.role = 'owner'
    order by f.id
    for update of f
  loop
    if exists (
      select 1 from public.family_members
      where family_id = r.family_id and user_id <> p_user
    ) then
      raise exception 'ownership_transfer_required' using detail = r.family_id::text;
    end if;
    v_families := v_families || r.family_id;
  end loop;

  delete from public.families where id = any (v_families);
  return v_families;
end;
$$;

revoke execute on function public.prepare_account_deletion(uuid) from public, anon, authenticated;

grant execute on function public.prepare_account_deletion(uuid) to service_role;

revoke execute on function public.finalize_account_deletion(uuid) from public, anon, authenticated;

grant execute on function public.finalize_account_deletion(uuid) to service_role;

-- 0020_family_owner_cascade.sql
-- Preserve the single-owner invariant while making account deletion safe.
-- A prepared family is frozen against new membership until deletion completes,
-- so Storage cannot be purged and then accidentally left attached to a live
-- family because somebody joined during the purge.

alter table public.families
  add column if not exists deletion_pending boolean not null default false;

create or replace function app.guard_single_owner()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_owner_exists boolean;
  v_deletion_pending boolean;
begin
  if tg_op = 'INSERT' then
    select deletion_pending into v_deletion_pending
    from public.families where id = new.family_id for update;
    if not found then
      raise exception 'family not found';
    end if;
    if v_deletion_pending then
      raise exception 'family_deletion_in_progress';
    end if;

    if new.role = 'owner' then
      select exists (
        select 1 from public.family_members
        where family_id = new.family_id and role = 'owner'
      ) into v_owner_exists;
      if v_owner_exists then
        raise exception 'family already has an owner';
      end if;
    end if;
    return new;

  elsif tg_op = 'UPDATE' then
    if new.family_id is distinct from old.family_id
       or new.user_id is distinct from old.user_id then
      raise exception 'family membership identity is immutable';
    end if;

    select deletion_pending into v_deletion_pending
    from public.families where id = old.family_id for update;
    if found and v_deletion_pending then
      raise exception 'family_deletion_in_progress';
    end if;

    if new.role = 'owner' and old.role <> 'owner' then
      select exists (
        select 1 from public.family_members
        where family_id = old.family_id
          and role = 'owner'
          and user_id <> old.user_id
      ) into v_owner_exists;
      if v_owner_exists then
        raise exception 'family already has an owner';
      end if;
    elsif old.role = 'owner' and new.role <> 'owner' then
      select exists (
        select 1 from public.family_members
        where family_id = old.family_id
          and role = 'owner'
          and user_id <> old.user_id
      ) into v_owner_exists;
      if not v_owner_exists then
        raise exception 'cannot demote the only owner';
      end if;
    end if;
    return new;

  elsif tg_op = 'DELETE' then
    -- FK cascade from a deleted family: permit internal cleanup. A direct
    -- deletion while the family still exists remains subject to owner checks.
    if not exists (
      select 1 from public.families where id = old.family_id
    ) then
      return old;
    end if;

    perform 1 from public.families where id = old.family_id for update;
    if old.role = 'owner' then
      select exists (
        select 1 from public.family_members
        where family_id = old.family_id
          and role = 'owner'
          and user_id <> old.user_id
      ) into v_owner_exists;
      if not v_owner_exists then
        raise exception 'cannot remove the only owner';
      end if;
    end if;
    return old;
  end if;

  return null;
end;
$$;

create or replace function public.prepare_account_deletion(p_user uuid)
returns uuid[]
language plpgsql
security definer
set search_path = public
as $$
declare
  r record;
  v_families uuid[] := '{}';
begin
  -- Lock each owned family while checking membership and marking it pending.
  -- Membership INSERT/UPDATE triggers take the same lock, so there is no
  -- window in which a new member can join after the check.
  for r in
    select f.id as family_id
    from public.families f
    join public.family_members fm on fm.family_id = f.id
    where fm.user_id = p_user and fm.role = 'owner'
    order by f.id
    for update of f
  loop
    if exists (
      select 1 from public.family_members
      where family_id = r.family_id and user_id <> p_user
    ) then
      raise exception 'ownership_transfer_required' using detail = r.family_id::text;
    end if;

    update public.families
    set deletion_pending = true
    where id = r.family_id;

    v_families := v_families || r.family_id;
  end loop;
  return v_families;
end;
$$;

-- 0021_tenant_scope_and_notification_guards.sql
-- Prevent a row creator/editor from moving family-owned records across tenant
-- boundaries, and make notification rows immutable except for read state.

create or replace function app.prevent_family_scope_change()
returns trigger
language plpgsql
set search_path = pg_catalog
as $$
begin
  if new.family_id is distinct from old.family_id then
    raise exception 'family_id is immutable on %', tg_table_name
      using errcode = '23514';
  end if;
  return new;
end;
$$;

-- Every mutable family-scoped row keeps its original family anchor.
do $$
declare
  t text;
begin
  foreach t in array array[
    'family_posts',
    'post_media',
    'post_comments',
    'notification_preferences'
  ]
  loop
    execute format('drop trigger if exists %I on public.%I', t || '_family_scope_immutable', t);
    execute format(
      'create trigger %I before update on public.%I for each row execute function app.prevent_family_scope_change()',
      t || '_family_scope_immutable', t
    );
  end loop;
end;
$$;

-- Notification recipients may only mark their own notification as read.
-- All content, routing, recipient, family and identity fields are server-owned.
create or replace function app.guard_notification_read_only()
returns trigger
language plpgsql
set search_path = pg_catalog
as $$
begin
  if (to_jsonb(new) - 'read_at') is distinct from (to_jsonb(old) - 'read_at') then
    raise exception 'notifications are read-only except read_at'
      using errcode = '23514';
  end if;

  new.read_at := coalesce(old.read_at, pg_catalog.now());
  return new;
end;
$$;

drop trigger if exists notifications_fields_immutable on public.notifications;

create trigger notifications_fields_immutable
  before update on public.notifications
  for each row execute function app.guard_notification_read_only();

-- Keep child records attached to a parent in the same family.
create or replace function app.post_media_validate()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_parent_family uuid;
begin
  select family_id into v_parent_family
  from public.family_posts where id = new.post_id;
  if not found or v_parent_family is distinct from new.family_id then
    raise exception 'post_media family must match its post';
  end if;
  if (storage.foldername(new.storage_path))[1] is distinct from new.family_id::text then
    raise exception 'post_media storage path must match its family';
  end if;
  return new;
end;
$$;

drop trigger if exists post_media_validate on public.post_media;

create trigger post_media_validate
  before insert or update on public.post_media
  for each row execute function app.post_media_validate();

create or replace function app.post_comments_validate()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_parent_family uuid;
begin
  select family_id into v_parent_family
  from public.family_posts where id = new.post_id;
  if not found or v_parent_family is distinct from new.family_id then
    raise exception 'post_comments family must match its post';
  end if;
  return new;
end;
$$;

drop trigger if exists post_comments_validate on public.post_comments;

create trigger post_comments_validate
  before insert or update on public.post_comments
  for each row execute function app.post_comments_validate();

-- 0022_protect_deletion_state.sql
-- The deletion_pending marker is a server-controlled lifecycle lock. Family
-- admins can update normal settings, but must not be able to clear the lock
-- while the account-deletion Edge Function is purging Storage.

create or replace function app.guard_family_deletion_state()
returns trigger
language plpgsql
set search_path = pg_catalog
as $$
begin
  if new.deletion_pending is distinct from old.deletion_pending
     and current_user not in ('postgres', 'service_role') then
    raise exception 'deletion state is server-managed'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists families_deletion_state_guard on public.families;

create trigger families_deletion_state_guard
  before update on public.families
  for each row execute function app.guard_family_deletion_state();

-- 0024_care_request_admin_claims.sql
-- Keep the claimant invariant without overriding the family-admin workflow.
-- Family admins may assign a request to another member, but the assignee must
-- still belong to that request's family. Non-admin helpers may claim only
-- for themselves.

create or replace function app.require_claimant_for_claim()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if old.status = 'open' and new.status = 'claimed' then
    if old.claimed_by is not null then
      raise exception 'request is already claimed';
    end if;
    if new.claimed_by is null then
      raise exception 'claiming requires claimed_by';
    end if;

    -- Admins retain their documented ability to coordinate/assign work.
    -- The assignee must nevertheless be a member of the same family.
    perform app.require_family_member(new.family_id, new.claimed_by);

    if not (app.is_family_admin(new.family_id) or app.is_platform_admin()) then
      if auth.uid() is null or new.claimed_by is distinct from auth.uid() then
        raise exception 'cannot claim on behalf of another member';
      end if;
    end if;
  end if;
  return new;
end;
$$;

-- 0025_audit_log_data_minimization.sql
-- Audit records should prove that a sensitive change occurred without
-- duplicating medication details, messages, invitation emails or other
-- personal content into a second long-lived table.

-- Redact legacy snapshots if this migration is ever applied after data exists.
update public.audit_logs a
set details = jsonb_build_object(
  'redacted', true,
  'field_names',
  (
    select coalesce(jsonb_agg(k order by k), '[]'::jsonb)
    from jsonb_object_keys(
      (case when jsonb_typeof(a.details -> 'before') = 'object'
        then a.details -> 'before' else '{}'::jsonb end)
      ||
      (case when jsonb_typeof(a.details -> 'after') = 'object'
        then a.details -> 'after' else '{}'::jsonb end)
    ) as keys(k)
  )
)
where a.details ? 'before' or a.details ? 'after';

-- Keep metadata deletion aligned with the same owner/admin rule as Storage.
drop policy if exists post_media_delete on public.post_media;

create policy post_media_delete on public.post_media
  for delete using (
    exists (
      select 1
      from public.family_posts p
      where p.id = post_media.post_id
        and p.family_id = post_media.family_id
        and (
          p.author_id = auth.uid()
          or app.is_family_admin(p.family_id)
        )
    )
  );

drop policy if exists post_media_insert on public.post_media;

create policy post_media_insert on public.post_media
  for insert with check (
    exists (
      select 1
      from public.family_posts p
      where p.id = post_media.post_id
        and p.family_id = post_media.family_id
        and (
          p.author_id = auth.uid()
          or app.is_family_admin(p.family_id)
        )
    )
    and (storage.foldername(storage_path))[1] = family_id::text
  );

-- Keep the object path bound to the same post as its metadata row.
create or replace function app.post_media_validate()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_parent_family uuid;
  v_folders text[];
begin
  select family_id into v_parent_family
  from public.family_posts where id = new.post_id;
  if not found or v_parent_family is distinct from new.family_id then
    raise exception 'post_media family must match its post';
  end if;

  v_folders := storage.foldername(new.storage_path);
  if v_folders[1] is distinct from new.family_id::text then
    raise exception 'post_media storage path must match its family';
  end if;
  if v_folders[2] is distinct from new.post_id::text then
    raise exception 'post_media storage path must match its post';
  end if;
  return new;
end;
$$;

drop trigger if exists post_media_validate on public.post_media;

create trigger post_media_validate
  before insert or update on public.post_media
  for each row execute function app.post_media_validate();

-- 0027_active_membership_mutation_guards.sql
-- Removing a user from a family must revoke both read access and the ability
-- to mutate records they authored or were previously assigned. Creator/author
-- checks are always nested inside current family membership.

create or replace function app.can_view_post(p_post uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.family_posts p
    where p.id = p_post
      and app.is_family_member(p.family_id)
      and (
        p.visibility = 'family'
        or app.is_family_admin(p.family_id)
        or p.author_id = auth.uid()
      )
  );
$$;

-- Family Council
drop policy if exists posts_update on public.family_posts;

create policy posts_update on public.family_posts
  for update using (
    app.is_family_member(family_id)
    and (author_id = auth.uid() or app.is_family_admin(family_id))
  );

drop policy if exists posts_delete on public.family_posts;

create policy posts_delete on public.family_posts
  for delete using (
    app.is_family_member(family_id)
    and (author_id = auth.uid() or app.is_family_admin(family_id))
  );

drop policy if exists comments_update on public.post_comments;

create policy comments_update on public.post_comments
  for update using (
    app.is_family_member(family_id)
    and (author_id = auth.uid() or app.is_family_admin(family_id))
  );

drop policy if exists comments_delete on public.post_comments;

create policy comments_delete on public.post_comments
  for delete using (
    app.is_family_member(family_id)
    and (author_id = auth.uid() or app.is_family_admin(family_id))
  );

drop policy if exists reactions_delete on public.post_reactions;

create policy reactions_delete on public.post_reactions
  for delete using (
    user_id = auth.uid()
    and exists (
      select 1 from public.family_posts p
      where p.id = post_reactions.post_id
        and app.is_family_member(p.family_id)
    )
  );

drop policy if exists post_media_insert on public.post_media;

create policy post_media_insert on public.post_media
  for insert with check (
    app.is_family_member(family_id)
    and exists (
      select 1
      from public.family_posts p
      where p.id = post_media.post_id
        and p.family_id = post_media.family_id
        and (p.author_id = auth.uid() or app.is_family_admin(p.family_id))
    )
    and (storage.foldername(storage_path))[1] = family_id::text
    and (storage.foldername(storage_path))[2] = post_id::text
  );

drop policy if exists post_media_delete on public.post_media;

create policy post_media_delete on public.post_media
  for delete using (
    app.is_family_member(family_id)
    and exists (
      select 1
      from public.family_posts p
      where p.id = post_media.post_id
        and p.family_id = post_media.family_id
        and (p.author_id = auth.uid() or app.is_family_admin(p.family_id))
    )
  );

-- Parent Home / care requests
drop policy if exists requests_update on public.care_requests;

create policy requests_update on public.care_requests
  for update to authenticated
  using (
    app.is_family_member(family_id)
    and (
      app.is_family_admin(family_id)
      or requested_by = auth.uid()
      or claimed_by = auth.uid()
      or (
        claimed_by is null
        and app.member_has_permission(family_id, 'viewRequests')
      )
    )
  )
  with check (
    app.is_family_member(family_id)
    and (
      app.is_family_admin(family_id)
      or requested_by = auth.uid()
      or claimed_by = auth.uid()
      or (
        claimed_by is null
        and app.member_has_permission(family_id, 'viewRequests')
      )
    )
  );

drop policy if exists requests_delete on public.care_requests;

create policy requests_delete on public.care_requests
  for delete using (
    app.is_family_member(family_id)
    and (requested_by = auth.uid() or app.is_family_admin(family_id))
  );

-- Retain only the newest pending invitation for each family/email pair,
-- then enforce the invariant under concurrent invitation creation.
with ranked_pending as (
  select id,
         row_number() over (
           partition by family_id, email
           order by created_at desc, id desc
         ) as position
  from public.family_invitations
  where status = 'pending'
)
update public.family_invitations invitations
set status = 'revoked'
from ranked_pending
where invitations.id = ranked_pending.id
  and ranked_pending.position > 1;

create unique index if not exists family_invitations_one_pending_per_email
  on public.family_invitations (family_id, email)
  where status = 'pending';

-- 0028_invitation_membership_integrity.sql
-- Invitations must never downgrade an existing member's role. Lock the
-- invitation while accepting it and leave an existing membership untouched.

create or replace function public.create_invitation(
  p_family_id uuid,
  p_email citext,
  p_role public.family_member_role default 'member'
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_token text;
begin
  if not app.is_family_admin(p_family_id) then
    raise exception 'family admin required';
  end if;
  if p_role = 'owner' then
    raise exception 'cannot invite an owner';
  end if;

  if exists (
    select 1
    from public.family_members fm
    join public.profiles p on p.id = fm.user_id
    where fm.family_id = p_family_id
      and p.email = p_email
  ) then
    raise exception 'user is already a family member';
  end if;

  update public.family_invitations
  set status = 'revoked'
  where family_id = p_family_id
    and email = p_email
    and status = 'pending';

  v_token := encode(extensions.gen_random_bytes(32), 'hex');
  insert into public.family_invitations (family_id, invited_by, email, token_hash, role)
  values (
    p_family_id,
    auth.uid(),
    p_email,
    encode(extensions.digest(v_token, 'sha256'), 'hex'),
    p_role
  );
  return v_token;
end;
$$;

create or replace function public.accept_invitation(p_token text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_invite public.family_invitations%rowtype;
begin
  if auth.uid() is null then
    raise exception 'authentication required';
  end if;

  select *
    into v_invite
  from public.family_invitations
  where token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex')
    and status = 'pending'
  limit 1
  for update;

  if not found then
    raise exception 'invitation not found or no longer valid';
  end if;
  if v_invite.expires_at < now() then
    raise exception 'invitation expired';
  end if;
  if v_invite.email <> auth.email() then
    raise exception 'this invitation was sent to another email address';
  end if;

  -- If another authorized flow added this person after the invitation was
  -- issued, accept the link without changing their existing role or settings.
  if not exists (
    select 1
    from public.family_members
    where family_id = v_invite.family_id
      and user_id = auth.uid()
  ) then
    insert into public.family_members (family_id, user_id, role, display_name, invited_by)
    values (
      v_invite.family_id,
      auth.uid(),
      v_invite.role,
      coalesce((select full_name from public.profiles where id = auth.uid()), ''),
      v_invite.invited_by
    )
    on conflict (family_id, user_id) do nothing;
  end if;

  update public.family_invitations
  set status = 'accepted', accepted_at = now()
  where id = v_invite.id;

  return v_invite.family_id;
end;
$$;

-- SECURITY DEFINER functions are not public APIs. Only authenticated family
-- users may call them; the functions still enforce admin/email checks inside.
revoke all on function public.create_invitation(uuid, citext, public.family_member_role)
  from public, anon;

revoke all on function public.accept_invitation(text)
  from public, anon;

grant execute on function public.create_invitation(uuid, citext, public.family_member_role)
  to authenticated;

grant execute on function public.accept_invitation(text)
  to authenticated;

-- 0029_family_membership_update_guard.sql
-- A member may edit their own display name, but cannot self-promote or grant
-- themselves permissions by updating their family_members row.

create or replace function app.guard_family_member_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.family_id is distinct from old.family_id
     or new.user_id is distinct from old.user_id then
    raise exception 'family membership identity is immutable';
  end if;

  -- Trusted backend operations (including FK cleanup during account
  -- deletion) may update membership metadata after identity is validated.
  if auth.role() = 'service_role' then
    return new;
  end if;

  if not app.is_family_admin(old.family_id) then
    if auth.uid() is distinct from old.user_id then
      raise exception 'only family admins can manage memberships';
    end if;

    if new.role is distinct from old.role
       or new.permissions is distinct from old.permissions
       or new.joined_at is distinct from old.joined_at
       or (new.invited_by is distinct from old.invited_by and new.invited_by is not null) then
      raise exception 'members may only change their display name';
    end if;
  end if;

  return new;
end;
$$;

-- Remove the legacy BEFORE UPDATE trigger that silently rewrote role/permissions.
-- Its trigger name sorts before this guard and would mask the intended error.
drop trigger if exists family_members_guard_escalation on public.family_members;

drop trigger if exists family_members_guard_update on public.family_members;

create trigger family_members_guard_update
  before update on public.family_members
  for each row execute function app.guard_family_member_update();

drop policy if exists family_members_update on public.family_members;

create policy family_members_update on public.family_members
  for update
  using (app.is_family_admin(family_id) or user_id = auth.uid())
  with check (app.is_family_admin(family_id) or user_id = auth.uid());

-- 0030_lock_profiles_during_account_deletion.sql
-- Account deletion must be the only path that removes a profile. Lock the
-- profile before Storage cleanup so the user cannot continue creating family
-- content while their authored objects are being purged.

alter table public.profiles
  add column if not exists deletion_pending boolean not null default false;

-- Direct REST deletion of profiles bypasses the Storage-aware Auth deletion
-- workflow. Service-role Auth deletion still cascades through this table.
drop policy if exists profiles_delete on public.profiles;

revoke delete on public.profiles from public, anon, authenticated;

-- Auth deletes users through its internal role; preserve the FK cascade path.
grant delete on public.profiles to service_role, supabase_auth_admin;

drop policy if exists profiles_delete_auth_admin on public.profiles;

create policy profiles_delete_auth_admin on public.profiles
  for delete to supabase_auth_admin using (true);

create or replace function app.guard_profile_deletion_state()
returns trigger
language plpgsql
set search_path = pg_catalog
as $$
begin
  if new.deletion_pending is distinct from old.deletion_pending
     and current_user not in ('postgres', 'service_role') then
    raise exception 'account deletion state is server-managed'
      using errcode = '42501';
  end if;

  if old.deletion_pending
     and current_user not in ('postgres', 'service_role') then
    raise exception 'account_deletion_in_progress'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_deletion_state_guard on public.profiles;

create trigger profiles_deletion_state_guard
  before update on public.profiles
  for each row execute function app.guard_profile_deletion_state();

-- All family helper functions treat a deletion-pending profile as inactive.
create or replace function app.is_platform_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = auth.uid()
      and p.app_role = 'admin'
      and not p.deletion_pending
  );
$$;

create or replace function app.is_profile_active(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $profile$
  select exists (
    select 1 from public.profiles p
    where p.id = p_user and not p.deletion_pending
  );
$profile$;

create or replace function app.family_role(f_target uuid)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select fm.role::text
  from public.family_members fm
  join public.profiles p on p.id = fm.user_id
  where fm.family_id = f_target
    and fm.user_id = auth.uid()
    and not p.deletion_pending
  limit 1;
$$;

create or replace function app.member_has_permission(f_target uuid, p_permission text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (
      select fm.permissions ->> p_permission
      from public.family_members fm
      join public.profiles p on p.id = fm.user_id
      where fm.family_id = f_target
        and fm.user_id = auth.uid()
        and not p.deletion_pending
    ),
    'false'
  )::boolean;
$$;

create or replace function app.require_family_member(p_family uuid, p_user uuid)
returns void
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if p_user is null then
    return;
  end if;

  if not exists (
    select 1
    from public.family_members fm
    join public.profiles p on p.id = fm.user_id
    where fm.family_id = p_family
      and fm.user_id = p_user
      and not p.deletion_pending
  ) then
    raise exception 'user % is not an active member of family %', p_user, p_family;
  end if;
end;
$$;
