-- FamilyCare baseline, part 3 of 4.
-- Derived from the proven FAMILY CARE OS schema, keeping only: profiles, families,
-- members and invitations, the family group (posts, media, comments, reactions),
-- daily check-ins, help requests, in-app notifications, audit and account lifecycle.

-- Serialize membership creation with the account-deletion profile lock.
-- The lock order is profile -> family in both paths.
create or replace function app.guard_single_owner()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_owner_exists boolean;
  v_deletion_pending boolean;
  v_profile_pending boolean;
begin
  if tg_op = 'INSERT' then
    select deletion_pending into v_profile_pending
    from public.profiles
    where id = new.user_id
    for update;
    if not found then
      raise exception 'profile not found';
    end if;
    select deletion_pending into v_deletion_pending
    from public.families
    where id = new.family_id
    for update;
    if not found then
      raise exception 'family not found';
    end if;
    if v_deletion_pending then
      raise exception 'family_deletion_in_progress';
    end if;
    if v_profile_pending then
      raise exception 'account_deletion_in_progress';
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

    select deletion_pending into v_profile_pending
    from public.profiles
    where id = old.user_id
    for update;
    select deletion_pending into v_deletion_pending
    from public.families
    where id = old.family_id
    for update;
    if found and v_deletion_pending then
      raise exception 'family_deletion_in_progress';
    end if;
    if found and v_profile_pending then
      raise exception 'account_deletion_in_progress';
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
    -- FK cascade from a deleted family: permit internal cleanup.
    if not exists (
      select 1 from public.families where id = old.family_id
    ) then
      return old;
    end if;

    select deletion_pending into v_deletion_pending
    from public.families
    where id = old.family_id
    for update;
    if found and v_deletion_pending then
      raise exception 'family_deletion_in_progress';
    end if;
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

-- A member must never be able to change their own role or permissions,
-- even if a future role helper is misconfigured. Admins may still manage
-- other members; trusted service-role maintenance remains permitted.
create or replace function app.guard_family_member_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $member_guard$
begin
  if new.family_id is distinct from old.family_id
     or new.user_id is distinct from old.user_id then
    raise exception 'family membership identity is immutable';
  end if;

  if auth.role() = 'service_role' then
    return new;
  end if;

  if auth.uid() = old.user_id
     and (
       new.role is distinct from old.role
       or new.permissions is distinct from old.permissions
       or new.joined_at is distinct from old.joined_at
       or (new.invited_by is distinct from old.invited_by and new.invited_by is not null)
     ) then
    raise exception 'members may only change their display name';
  end if;

  if not app.is_family_admin(old.family_id)
     and auth.uid() is distinct from old.user_id then
    raise exception 'only family admins can manage memberships';
  end if;

  return new;
end;
$member_guard$;

-- Prepare is idempotent and locks the profile before checking/locking families.
-- The profile lock prevents further family access while the Edge Function
-- removes authored Storage objects and finalizes Auth deletion.
create or replace function public.prepare_account_deletion(p_user uuid)
returns uuid[]
language plpgsql
security definer
set search_path = public
as $$
declare
  r record;
  v_families uuid[] := '{}';
  v_profile_pending boolean;
begin
  select deletion_pending into v_profile_pending
  from public.profiles
  where id = p_user
  for update;
  if not found then
    raise exception 'profile_not_found';
  end if;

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

  update public.profiles
  set deletion_pending = true
  where id = p_user
    and not deletion_pending;

  return v_families;
end;
$$;

-- Former members cannot mutate their membership row after the profile lock.
drop policy if exists family_members_update on public.family_members;

create policy family_members_update on public.family_members
  for update using (
    app.is_family_member(family_id)
    and (app.is_family_admin(family_id) or user_id = auth.uid())
  );

drop policy if exists family_members_delete on public.family_members;

create policy family_members_delete on public.family_members
  for delete using (
    app.is_family_member(family_id)
    and (app.is_family_admin(family_id) or user_id = auth.uid())
  );

-- New post media must be uploaded by the post author. This prevents another
-- member from creating new objects under a departing user's post after their
-- profile lock is acquired. Admins retain delete/moderation access.
drop policy if exists post_media_insert on public.post_media;

create policy post_media_insert on public.post_media
  for insert with check (
    app.is_family_member(family_id)
    and exists (
      select 1
      from public.family_posts p
      where p.id = post_media.post_id
        and p.family_id = post_media.family_id
        and p.author_id = auth.uid()
    )
    and (storage.foldername(storage_path))[1] = family_id::text
    and (storage.foldername(storage_path))[2] = post_id::text
  );

-- A database cascade must not discard media metadata while its Storage object
-- still exists. App and Edge Function flows remove the object first.
create or replace function app.guard_post_media_storage_delete()
returns trigger
language plpgsql
security definer
set search_path = public
as $media_guard$
begin
  if exists (
    select 1
    from storage.objects o
    where o.bucket_id = 'family-media'
      and o.name = old.storage_path
  ) then
    raise exception 'remove storage object before deleting media metadata';
  end if;
  return old;
end;
$media_guard$;

drop trigger if exists post_media_storage_delete_guard on public.post_media;

create trigger post_media_storage_delete_guard
  before delete on public.post_media
  for each row execute function app.guard_post_media_storage_delete();

-- Profile-scoped buckets must also respect the account-deletion lock. This
-- closes the race where a pending user could upload a new avatar or feedback
-- screenshot after the Edge Function had already purged their folders.
drop policy if exists avatars_select on storage.objects;

create policy avatars_select on storage.objects
  for select using (
    bucket_id = 'avatars'
    and app.is_profile_active(auth.uid())
    and (
      (storage.foldername(name))[1] = auth.uid()::text
      or exists (
        select 1
        from public.family_members mine
        join public.family_members theirs on mine.family_id = theirs.family_id
        where mine.user_id = auth.uid()
          and theirs.user_id = ((storage.foldername(name))[1])::uuid
          and app.is_profile_active(theirs.user_id)
          and app.is_family_member(mine.family_id)
      )
    )
  );

drop policy if exists avatars_insert on storage.objects;

create policy avatars_insert on storage.objects
  for insert with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
    and app.is_profile_active(auth.uid())
  );

drop policy if exists avatars_delete on storage.objects;

create policy avatars_delete on storage.objects
  for delete using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
    and app.is_profile_active(auth.uid())
  );

-- 0031_data_api_grants.sql
-- Supabase changed the default for new projects: public tables are no longer
-- automatically exposed through the Data API. Grant only the operations the
-- client needs; RLS remains the row-level authorization boundary.
--
-- IMPORTANT: no grants to anon for family, profile, care, medication, or
-- notification data. Anonymous submissions are limited to feedback forms.

grant usage on schema public to anon, authenticated, service_role;

-- Supabase's local/legacy default ACLs may grant access through PUBLIC. Remove
-- inherited access first, then explicitly add only the documented exceptions.
revoke all on all tables in schema public from public, anon;

revoke all on all sequences in schema public from public, anon;

revoke all on all functions in schema public from public, anon, authenticated;

-- Internal authorization helpers are not part of the exposed Data API schema.
revoke all on schema app from public, anon;

grant usage on schema app to authenticated, service_role;

revoke execute on all functions in schema app from public, anon;

grant execute on all functions in schema app to authenticated, service_role;

-- Trusted server-side operations.
grant all privileges on all tables in schema public to service_role;

grant usage, select on all sequences in schema public to service_role;

-- User profiles: no direct profile deletion; the account-deletion workflow
-- and Supabase Auth's internal role are the only deletion paths.
grant select, insert, update on public.profiles to authenticated;

-- Family and coordination data. RLS policies enforce active membership,
-- role, ownership, and per-family permissions for every operation.
grant select, update, delete on public.families to authenticated;

grant select, insert, update, delete on public.family_members to authenticated;

grant select, update on public.family_invitations to authenticated;

grant select, insert, update, delete on public.family_posts to authenticated;

grant select, insert, delete on public.post_media to authenticated;

grant select, insert, update, delete on public.post_comments to authenticated;

grant select, insert, delete on public.post_reactions to authenticated;

grant select, insert, delete on public.daily_checkins to authenticated;

grant select, insert, update, delete on public.care_requests to authenticated;

-- Server-created notifications: clients can read and mark as read only.
grant select, update on public.notifications to authenticated;

grant select, insert, update on public.notification_preferences to authenticated;


grant select on public.audit_logs to authenticated;

-- Lock down the known public SECURITY DEFINER RPC surface. Trigger functions
-- remain executable by their owning role when fired by their triggers.
revoke all on function public.create_family(text, text) from public, anon;

revoke all on function public.create_invitation(uuid, citext, public.family_member_role) from public, anon;

revoke all on function public.accept_invitation(text) from public, anon;

revoke all on function public.revoke_invitation(uuid) from public, anon;

grant execute on function public.create_family(text, text) to authenticated;

grant execute on function public.create_invitation(uuid, citext, public.family_member_role) to authenticated;

grant execute on function public.accept_invitation(text) to authenticated;

grant execute on function public.revoke_invitation(uuid) to authenticated;

create or replace function public.handle_new_user()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, new.email, coalesce(new.raw_user_meta_data ->> 'full_name', ''))
  on conflict (id) do nothing;
  return new;
end;
$$;

revoke all on function public.prepare_account_deletion(uuid) from public, anon, authenticated;

revoke all on function public.finalize_account_deletion(uuid) from public, anon, authenticated;

grant execute on function public.prepare_account_deletion(uuid) to service_role;

grant execute on function public.finalize_account_deletion(uuid) to service_role;

-- 0037_account_lifecycle_rpc_guards.sql
-- The four public SECURITY DEFINER RPCs are intentional application entry
-- points. Keep them callable only by authenticated users, make their auth and
-- input checks explicit, and lock the search_path against object shadowing.

create or replace function public.create_family(
  p_name text,
  p_timezone text default null
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public, auth, extensions, app
as $$
declare
  v_family uuid;
  v_timezone text := coalesce(nullif(btrim(p_timezone), ''), 'America/New_York');
begin
  if auth.uid() is null then
    raise exception 'authentication required' using errcode = '28000';
  end if;

  if p_name is null or length(btrim(p_name)) not between 1 and 80 then
    raise exception 'family name must contain between 1 and 80 characters'
      using errcode = '22023';
  end if;

  if not exists (
    select 1 from pg_catalog.pg_timezone_names where name = v_timezone
  ) then
    raise exception 'invalid family timezone' using errcode = '22023';
  end if;

  if exists (
    select 1 from public.family_members where user_id = auth.uid()
  ) then
    raise exception 'you already belong to a family';
  end if;

  insert into public.families (name, timezone)
  values (btrim(p_name), v_timezone)
  returning id into v_family;

  insert into public.family_members (family_id, user_id, role, display_name)
  values (
    v_family,
    auth.uid(),
    'owner',
    coalesce((select full_name from public.profiles where id = auth.uid()), '')
  );

  return v_family;
end;
$$;

create or replace function public.create_invitation(
  p_family_id uuid,
  p_email public.citext,
  p_role public.family_member_role default 'member'
)
returns text
language plpgsql
security definer
set search_path = pg_catalog, public, auth, extensions, app
as $$
declare
  v_token text;
  v_email text := lower(btrim(p_email::text));
begin
  if auth.uid() is null then
    raise exception 'authentication required' using errcode = '28000';
  end if;
  if p_family_id is null then
    raise exception 'family is required' using errcode = '22023';
  end if;
  if p_email is null
     or length(v_email) not between 5 and 254
     or v_email !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' then
    raise exception 'valid invitation email required' using errcode = '22023';
  end if;
  if p_role is null or p_role = 'owner' then
    raise exception 'cannot invite an owner' using errcode = '22023';
  end if;
  if not app.is_family_admin(p_family_id) then
    raise exception 'family admin required' using errcode = '42501';
  end if;

  if exists (
    select 1
    from public.family_members fm
    join public.profiles p on p.id = fm.user_id
    where fm.family_id = p_family_id
      and p.email = v_email::public.citext
  ) then
    raise exception 'user is already a family member';
  end if;

  update public.family_invitations
  set status = 'revoked'
  where family_id = p_family_id
    and email = v_email::public.citext
    and status = 'pending';

  v_token := encode(extensions.gen_random_bytes(32), 'hex');
  insert into public.family_invitations (family_id, invited_by, email, token_hash, role)
  values (
    p_family_id,
    auth.uid(),
    v_email::public.citext,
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
set search_path = pg_catalog, public, auth, extensions, app
as $$
declare
  v_invite public.family_invitations%rowtype;
begin
  if auth.uid() is null then
    raise exception 'authentication required' using errcode = '28000';
  end if;
  if p_token is null or p_token !~ '^[0-9a-fA-F]{64}$' then
    raise exception 'invalid invitation token' using errcode = '22023';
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
  if v_invite.email <> auth.email()::public.citext then
    raise exception 'this invitation was sent to another email address';
  end if;

  if not exists (
    select 1 from public.family_members
    where family_id = v_invite.family_id and user_id = auth.uid()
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

create or replace function public.revoke_invitation(p_invitation_id uuid)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, auth, extensions, app
as $$
begin
  if auth.uid() is null then
    raise exception 'authentication required' using errcode = '28000';
  end if;
  if p_invitation_id is null then
    raise exception 'invitation is required' using errcode = '22023';
  end if;

  update public.family_invitations
  set status = 'revoked'
  where id = p_invitation_id
    and status = 'pending'
    and app.is_family_admin(family_id);
  if not found then
    raise exception 'invitation not found, already handled, or not an admin'
      using errcode = '42501';
  end if;
end;
$$;

revoke all on function public.create_family(text, text) from public, anon;

revoke all on function public.create_invitation(uuid, public.citext, public.family_member_role) from public, anon;

revoke all on function public.accept_invitation(text) from public, anon;

revoke all on function public.revoke_invitation(uuid) from public, anon;

grant execute on function public.create_family(text, text) to authenticated;

grant execute on function public.create_invitation(uuid, public.citext, public.family_member_role) to authenticated;

grant execute on function public.accept_invitation(text) to authenticated;

grant execute on function public.revoke_invitation(uuid) to authenticated;

-- 0038_move_citext_to_extensions.sql
-- Keep extension objects out of the exposed public schema. The RPC accepts
-- plain text so PostgREST does not need to expose extension-specific types.
alter extension citext set schema extensions;

drop function public.create_invitation(uuid, extensions.citext, public.family_member_role);

create function public.create_invitation(
  p_family_id uuid,
  p_email text,
  p_role public.family_member_role default 'member'
)
returns text
language plpgsql
security definer
set search_path = pg_catalog, public, auth, extensions, app
as $$
declare
  v_token text;
  v_email text := lower(btrim(p_email));
begin
  if auth.uid() is null then
    raise exception 'authentication required' using errcode = '28000';
  end if;
  if p_family_id is null then
    raise exception 'family is required' using errcode = '22023';
  end if;
  if p_email is null
     or length(v_email) not between 5 and 254
     or v_email !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' then
    raise exception 'valid invitation email required' using errcode = '22023';
  end if;
  if p_role is null or p_role = 'owner' then
    raise exception 'cannot invite an owner' using errcode = '22023';
  end if;
  if not app.is_family_admin(p_family_id) then
    raise exception 'family admin required' using errcode = '42501';
  end if;

  if exists (
    select 1
    from public.family_members fm
    join public.profiles p on p.id = fm.user_id
    where fm.family_id = p_family_id
      and p.email = v_email::extensions.citext
  ) then
    raise exception 'user is already a family member';
  end if;

  update public.family_invitations
  set status = 'revoked'
  where family_id = p_family_id
    and email = v_email::extensions.citext
    and status = 'pending';

  v_token := encode(extensions.gen_random_bytes(32), 'hex');
  insert into public.family_invitations (family_id, invited_by, email, token_hash, role)
  values (
    p_family_id,
    auth.uid(),
    v_email::extensions.citext,
    encode(extensions.digest(v_token, 'sha256'), 'hex'),
    p_role
  );
  return v_token;
end;
$$;

revoke all on function public.create_invitation(uuid, text, public.family_member_role) from public, anon;

grant execute on function public.create_invitation(uuid, text, public.family_member_role) to authenticated;

-- Refresh the invitation-acceptance body after relocating citext: PL/pgSQL
-- stores its source text, so explicitly update the qualified type reference.
create or replace function public.accept_invitation(p_token text)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public, auth, extensions, app
as $$
declare
  v_invite public.family_invitations%rowtype;
begin
  if auth.uid() is null then
    raise exception 'authentication required' using errcode = '28000';
  end if;
  if p_token is null or p_token !~ '^[0-9a-fA-F]{64}$' then
    raise exception 'invalid invitation token' using errcode = '22023';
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
  if v_invite.email <> auth.email()::extensions.citext then
    raise exception 'this invitation was sent to another email address';
  end if;

  if not exists (
    select 1 from public.family_members
    where family_id = v_invite.family_id and user_id = auth.uid()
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

-- 0039_refresh_invitation_citext_reference.sql
-- Recompile the PL/pgSQL body with the relocated citext type schema.
create or replace function public.accept_invitation(p_token text)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public, auth, extensions, app
as $$
declare
  v_invite public.family_invitations%rowtype;
begin
  if auth.uid() is null then
    raise exception 'authentication required' using errcode = '28000';
  end if;
  if p_token is null or p_token !~ '^[0-9a-fA-F]{64}$' then
    raise exception 'invalid invitation token' using errcode = '22023';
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
  if v_invite.email <> auth.email()::extensions.citext then
    raise exception 'this invitation was sent to another email address';
  end if;

  if not exists (
    select 1 from public.family_members
    where family_id = v_invite.family_id and user_id = auth.uid()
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

-- 0040_security_advisor_cleanup.sql
-- Remove duplicate invitation index and overlapping settings policies.
-- Keep the original partial unique index from 0003.
drop index if exists public.family_invitations_one_pending_per_email;

-- 0047_council_media_upload_limits.sql
-- Bind private Family Council Storage objects to their post_media metadata row.
-- The composer must insert metadata before uploading the object.

create or replace function app.validate_post_media_upload_metadata()
returns trigger
language plpgsql
set search_path = pg_catalog, public
as $$
declare
  v_count integer;
begin
  if new.media_type = 'image' and new.mime_type not in (
    'image/jpeg', 'image/png', 'image/webp', 'image/heic'
  ) then
    raise exception using errcode = '23514', message = 'post_media_mime_type_invalid';
  elsif new.media_type = 'video' and new.mime_type not in (
    'video/mp4', 'video/quicktime'
  ) then
    raise exception using errcode = '23514', message = 'post_media_mime_type_invalid';
  elsif new.media_type = 'audio' and new.mime_type not in (
    'audio/m4a', 'audio/webm', 'audio/mpeg', 'audio/wav'
  ) then
    raise exception using errcode = '23514', message = 'post_media_mime_type_invalid';
  end if;

  if new.duration_seconds is not null and (new.duration_seconds < 0 or new.duration_seconds > 120) then
    raise exception using errcode = '23514', message = 'post_media_duration_limit_exceeded';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(new.post_id::text, 0)
  );

  select count(*)::integer into v_count
  from public.post_media pm
  where pm.post_id = new.post_id
    and pm.id <> new.id;

  if v_count >= 6 then
    raise exception using errcode = '23514', message = 'post_media_limit_exceeded';
  end if;

  return new;
end;
$$;

revoke all on function app.validate_post_media_upload_metadata() from public, anon, authenticated;

drop trigger if exists post_media_upload_metadata_guard on public.post_media;

create trigger post_media_upload_metadata_guard
  before insert or update on public.post_media
  for each row execute function app.validate_post_media_upload_metadata();

-- Require an actual matching email claim when accepting email invitations.
-- SQL's <> comparison yields NULL when auth.email() is NULL, and PL/pgSQL
-- does not treat NULL as TRUE in an IF condition. IS DISTINCT FROM closes it.
-- Preserve the hardened function definition from migration 0038, including
-- its locked search_path, token validation, and extensions.citext reference.
create or replace function public.accept_invitation(p_token text)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public, auth, extensions, app
as $$
declare
  v_invite public.family_invitations%rowtype;
begin
  if auth.uid() is null then
    raise exception 'authentication required' using errcode = '28000';
  end if;
  if p_token is null or p_token !~ '^[0-9a-fA-F]{64}$' then
    raise exception 'invalid invitation token' using errcode = '22023';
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
  if v_invite.email is distinct from auth.email()::extensions.citext then
    raise exception 'this invitation was sent to another email address';
  end if;

  if not exists (
    select 1 from public.family_members
    where family_id = v_invite.family_id and user_id = auth.uid()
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

-- 0055_atomic_council_reactions.sql
-- Serialize each user's toggle for a given post/reaction.
create or replace function public.toggle_post_reaction(p_post_id uuid, p_reaction text)
returns boolean
language plpgsql security definer
set search_path = pg_catalog, public, app
as $$
declare
  v_user_id uuid := auth.uid();
  v_exists boolean;
begin
  if v_user_id is null then
    raise exception 'authentication required' using errcode = '42501';
  end if;
  if p_reaction not in ('like', 'love', 'celebrate') then
    raise exception 'unsupported reaction' using errcode = '23514';
  end if;
  if not app.can_view_post(p_post_id) then
    raise exception 'post not found or not visible' using errcode = '42501';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_post_id::text || ':' || v_user_id::text || ':' || p_reaction, 0)
  );

  select exists (
    select 1 from public.post_reactions
    where post_id = p_post_id and user_id = v_user_id and reaction = p_reaction
  ) into v_exists;

  if v_exists then
    delete from public.post_reactions
    where post_id = p_post_id and user_id = v_user_id and reaction = p_reaction;
    return false;
  end if;

  insert into public.post_reactions (post_id, user_id, reaction)
  values (p_post_id, v_user_id, p_reaction);
  return true;
end;
$$;

revoke all on function public.toggle_post_reaction(uuid, text) from public, anon;

grant execute on function public.toggle_post_reaction(uuid, text) to authenticated;

-- 0056_daily_checkin_timestamp_integrity.sql
-- Authenticated clients may create only their own check-in, and the recorded
-- time is assigned by PostgreSQL rather than trusted from client input.

create or replace function app.guard_daily_checkin_insert()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, app
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    -- SECURITY DEFINER changes current_user to the function owner, so use
    -- the verified JWT role claim rather than current_user for this exception.
    if auth.role() = 'service_role' then
      return new;
    end if;
    raise exception 'authentication required' using errcode = '42501';
  end if;

  if new.user_id is distinct from v_uid then
    raise exception 'check-in user must match the authenticated user'
      using errcode = '42501';
  end if;

  perform app.require_family_member(new.family_id, v_uid);

  -- Never accept a client-supplied past or future check-in timestamp.
  new.checked_in_at := pg_catalog.now();
  return new;
end;
$$;

drop trigger if exists daily_checkins_insert_guard on public.daily_checkins;

create trigger daily_checkins_insert_guard
  before insert on public.daily_checkins
  for each row execute function app.guard_daily_checkin_insert();
