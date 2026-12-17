-- FamilyCare baseline, part 1 of 4.
-- Derived from the proven FAMILY CARE OS schema, keeping only: profiles, families,
-- members and invitations, the family group (posts, media, comments, reactions),
-- daily check-ins, help requests, in-app notifications, audit and account lifecycle.

-- 0001_init.sql — extensions, helper schema, shared triggers
-- FAMILY CARE OS — all migrations are versioned and applied with `supabase db push`.

create extension if not exists pgcrypto;

create extension if not exists citext;

-- SQL-language function bodies are fully validated (including table
-- references) at creation time. The helpers below reference public.profiles
-- (0002) and public.family_members (0003), so body validation must be
-- deferred until those tables exist. Runtime behaviour is covered by the
-- pgTAP RLS tests in supabase/tests/.
set check_function_bodies = off;

-- ---------------------------------------------------------------------------
-- Helper schema. All functions are `security definer` with a LOCKED
-- search_path (mandatory to avoid function-injection via search_path).
-- ---------------------------------------------------------------------------
create schema if not exists app;

-- Platform admins (for admin panel / billing config). Default is 'user'.
create or replace function app.is_platform_admin()
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.app_role = 'admin'
  );
$$;

create or replace function app.family_role(f_target uuid)
returns text
language sql stable security definer set search_path = public
as $$
  select fm.role::text
  from public.family_members fm
  where fm.family_id = f_target
    and fm.user_id = auth.uid()
  limit 1;
$$;

create or replace function app.is_family_member(f_target uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select app.family_role(f_target) is not null;
$$;

create or replace function app.is_family_admin(f_target uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select app.family_role(f_target) in ('owner', 'admin');
$$;

-- Used by validation triggers: the given user must belong to the family.
create or replace function app.require_family_member(p_family uuid, p_user uuid)
returns void
language plpgsql stable security definer set search_path = public
as $$
begin
  if p_user is null then
    return;
  end if;
  if not exists (
    select 1 from public.family_members fm
    where fm.family_id = p_family and fm.user_id = p_user
  ) then
    raise exception 'user % is not a member of family %', p_user, p_family;
  end if;
end;
$$;

-- Per-member JSON permission flag (viewCheckins, viewRequests,
-- manageMedications, manageAppointments). Policies MUST use this helper
-- instead of an inline subquery: an inline `fm.family_id = family_id`
-- silently binds `family_id` to fm (always true), so a member's flag from
-- ANY family would leak into every other family they belong to. The helper
-- takes the target family explicitly, which removes the ambiguity.
create or replace function app.member_has_permission(f_target uuid, p_permission text)
returns boolean
language sql stable security definer set search_path = public
as $$
  select coalesce(
    (select fm.permissions->>p_permission
     from public.family_members fm
     where fm.family_id = f_target
       and fm.user_id = auth.uid()),
    'false')::boolean;
$$;

-- back to strict validation for every later migration file
set check_function_bodies = on;

-- ---------------------------------------------------------------------------
-- updated_at maintenance
-- ---------------------------------------------------------------------------
create or replace function app.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- 0002_profiles.sql — user profiles for authenticated users.
-- The auth user row lives in auth.users (Supabase Auth); profiles holds
-- app-level identity. app_role is NOT user-writable (guard trigger below).

create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  email       citext not null unique,
  full_name   text not null default '',
  avatar_path text,
  app_role    text not null default 'user' check (app_role in ('user', 'admin')),
  locale      text not null default 'en' check (locale in ('en', 'ar', 'fr')),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index profiles_app_role_idx on public.profiles (app_role) where app_role = 'admin';

alter table public.profiles enable row level security;

create policy profiles_select on public.profiles
  for select using (id = auth.uid() or app.is_platform_admin());

create policy profiles_insert on public.profiles
  for insert with check (id = auth.uid());

create policy profiles_update on public.profiles
  for update using (id = auth.uid() or app.is_platform_admin());

create policy profiles_delete on public.profiles
  for delete using (id = auth.uid() or app.is_platform_admin());

-- Users may not promote themselves to admin or change their email here.
-- (Email changes go through Supabase Auth.)
create or replace function app.profiles_guard_changes()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if not app.is_platform_admin() then
    new.app_role := old.app_role;
    new.email    := old.email;
    new.id       := old.id;
  end if;
  return new;
end;
$$;

create trigger profiles_guard_changes
  before update on public.profiles
  for each row execute function app.profiles_guard_changes();

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function app.set_updated_at();

-- 0003_families.sql — families, membership, invitations.
-- A family is private: all access flows through family_members.

create type public.family_member_role as enum ('owner', 'admin', 'parent', 'member');

create table public.families (
  id                    uuid primary key default gen_random_uuid(),
  name                  text not null check (length(btrim(name)) between 1 and 80),
  timezone              text not null default 'America/New_York',
  -- daily check-in expectations (nudge engine, Phase 6)
  checkin_expected_at   time not null default '09:00',
  checkin_grace_minutes int not null default 120 check (checkin_grace_minutes between 15 and 720),
  -- rotating responsibilities (Phase 4)
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);

create table public.family_members (
  family_id    uuid not null references public.families (id) on delete cascade,
  user_id      uuid not null references public.profiles (id) on delete cascade,
  role         public.family_member_role not null default 'member',
  display_name text not null default '',
  -- per-member visibility/config flags (JSON so new flags need no migration):
  -- viewCheckins, viewRequests, manageMedications, manageAppointments
  permissions  jsonb not null default '{"viewCheckins": true, "viewRequests": true}'::jsonb,
  invited_by   uuid references public.profiles (id) on delete set null,
  joined_at    timestamptz not null default now(),
  primary key (family_id, user_id)
);

create index family_members_user_idx on public.family_members (user_id);

create table public.family_invitations (
  id          uuid primary key default gen_random_uuid(),
  family_id   uuid not null references public.families (id) on delete cascade,
  invited_by  uuid references public.profiles (id) on delete set null,
  email       citext not null,
  -- raw token exists only inside the invitation email/link
  token_hash  text not null unique,
  role        public.family_member_role not null default 'member' check (role in ('admin', 'parent', 'member')),
  status      text not null default 'pending' check (status in ('pending', 'accepted', 'revoked')),
  expires_at  timestamptz not null default now() + interval '7 days',
  accepted_at timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create unique index family_invitations_one_pending
  on public.family_invitations (family_id, email) where status = 'pending';

alter table public.families enable row level security;

alter table public.family_members enable row level security;

alter table public.family_invitations enable row level security;

-- families ------------------------------------------------------------------
create policy families_select on public.families
  for select using (app.is_family_member(id));

create policy families_update on public.families
  for update using (app.is_family_admin(id));

create policy families_delete on public.families
  for delete using (app.family_role(id) = 'owner');

-- no insert/update-via-RPC exception: family creation happens only through
-- create_family() below (no insert policy = denied for clients).

-- family_members ------------------------------------------------------------
create policy family_members_select on public.family_members
  for select using (app.is_family_member(family_id));

create policy family_members_insert on public.family_members
  for insert with check (app.is_family_admin(family_id));

create policy family_members_update on public.family_members
  for update using (app.is_family_admin(family_id) or user_id = auth.uid());

create policy family_members_delete on public.family_members
  for delete using (app.is_family_admin(family_id) or user_id = auth.uid());

-- invitations ----------------------------------------------------------------
create policy invitations_select on public.family_invitations
  for select using (app.is_family_admin(family_id) or email = auth.email());

create policy invitations_revoke on public.family_invitations
  for update using (app.is_family_admin(family_id))
  with check (status = 'revoked');

-- no insert policy: invitations are created only via create_invitation().

-- exactly one owner per family; owner can never be demoted/removed silently.
create or replace function app.guard_single_owner()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  v_owners int;
begin
  if tg_op = 'INSERT' then
    if new.role = 'owner' then
      select count(*) into v_owners
      from public.family_members
      where family_id = new.family_id and role = 'owner';
      if v_owners > 0 then
        raise exception 'family already has an owner';
      end if;
    end if;
    return new;
  elsif tg_op = 'UPDATE' then
    if old.role = 'owner' and new.role <> 'owner' then
      select count(*) into v_owners
      from public.family_members
      where family_id = old.family_id and role = 'owner' and user_id <> old.user_id;
      if v_owners = 0 then
        raise exception 'cannot demote the only owner';
      end if;
    end if;
    return new;
  elsif tg_op = 'DELETE' then
    if old.role = 'owner' then
      select count(*) into v_owners
      from public.family_members
      where family_id = old.family_id and role = 'owner' and user_id <> old.user_id;
      if v_owners = 0 then
        raise exception 'cannot remove the only owner';
      end if;
    end if;
    return old;
  end if;
end;
$$;

create trigger family_members_guard_owner
  before insert or update or delete on public.family_members
  for each row execute function app.guard_single_owner();

create trigger family_invitations_set_updated_at
  before update on public.family_invitations
  for each row execute function app.set_updated_at();

-- 0004_council.sql — The Family Council (private family social network).

create type public.post_visibility as enum ('family', 'admins');

create table public.family_posts (
  id         uuid primary key default gen_random_uuid(),
  family_id  uuid not null references public.families (id) on delete cascade,
  author_id  uuid not null references public.profiles (id) on delete cascade,
  content    text not null default '' check (char_length(content) <= 4000),
  post_type  text not null default 'post' check (post_type in ('post', 'announcement', 'memory', 'birthday')),
  visibility public.post_visibility not null default 'family',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index family_posts_family_idx on public.family_posts (family_id, created_at desc);

create table public.post_media (
  id               uuid primary key default gen_random_uuid(),
  post_id          uuid not null references public.family_posts (id) on delete cascade,
  family_id        uuid not null references public.families (id) on delete cascade,
  media_type       text not null check (media_type in ('image', 'video', 'audio')),
  storage_path     text not null,  -- family-media/{family_id}/...
  mime_type        text not null,
  width            int,
  height           int,
  duration_seconds int,
  position         int not null default 0,
  created_at       timestamptz not null default now()
);

create index post_media_post_idx on public.post_media (post_id, position);

create table public.post_comments (
  id                 uuid primary key default gen_random_uuid(),
  post_id            uuid not null references public.family_posts (id) on delete cascade,
  family_id          uuid not null references public.families (id) on delete cascade,
  author_id          uuid not null references public.profiles (id) on delete cascade,
  parent_comment_id  uuid references public.post_comments (id) on delete cascade,
  content            text not null check (char_length(btrim(content)) between 1 and 1000),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);

create index post_comments_post_idx on public.post_comments (post_id, created_at);

create table public.post_reactions (
  post_id    uuid not null references public.family_posts (id) on delete cascade,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  reaction   text not null check (reaction in ('like', 'love', 'celebrate')),
  created_at timestamptz not null default now(),
  primary key (post_id, user_id, reaction)
);

alter table public.family_posts enable row level security;

alter table public.post_media enable row level security;

alter table public.post_comments enable row level security;

alter table public.post_reactions enable row level security;

-- Single decision point for post visibility, reused by child tables.
create or replace function app.can_view_post(p_post uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.family_posts p
    where p.id = p_post
      and (
        (p.visibility = 'family' and app.is_family_member(p.family_id))
        or (p.visibility = 'admins' and app.is_family_admin(p.family_id))
        or p.author_id = auth.uid()
      )
  );
$$;

-- posts
create policy posts_select on public.family_posts
  for select using (app.can_view_post(id));

create policy posts_insert on public.family_posts
  for insert with check (author_id = auth.uid() and app.is_family_member(family_id));

create policy posts_update on public.family_posts
  for update using (author_id = auth.uid() or app.is_family_admin(family_id));

create policy posts_delete on public.family_posts
  for delete using (author_id = auth.uid() or app.is_family_admin(family_id));

-- media: visible exactly when the parent post is visible; upload paths are
-- validated against the storage-layer family folder convention.
create policy post_media_select on public.post_media
  for select using (app.can_view_post(post_id));

create policy post_media_insert on public.post_media
  for insert with check (
    app.can_view_post(post_id)
    and (storage.foldername(storage_path))[1] = family_id::text
  );

create policy post_media_delete on public.post_media
  for delete using (app.can_view_post(post_id));

-- comments (threaded via parent_comment_id)
create policy comments_select on public.post_comments
  for select using (app.can_view_post(post_id));

create policy comments_insert on public.post_comments
  for insert with check (author_id = auth.uid() and app.can_view_post(post_id));

create policy comments_update on public.post_comments
  for update using (author_id = auth.uid() or app.is_family_admin(family_id));

create policy comments_delete on public.post_comments
  for delete using (author_id = auth.uid() or app.is_family_admin(family_id));

-- reactions: members react on visible posts; users manage their own
create policy reactions_select on public.post_reactions
  for select using (app.can_view_post(post_id));

create policy reactions_insert on public.post_reactions
  for insert with check (user_id = auth.uid() and app.can_view_post(post_id));

create policy reactions_delete on public.post_reactions
  for delete using (user_id = auth.uid());

create trigger family_posts_set_updated_at
  before update on public.family_posts
  for each row execute function app.set_updated_at();

create trigger post_comments_set_updated_at
  before update on public.post_comments
  for each row execute function app.set_updated_at();

-- 0005_care_daily.sql — Parent Home: daily check-ins and care requests.

create table public.daily_checkins (
  id            uuid primary key default gen_random_uuid(),
  family_id     uuid not null references public.families (id) on delete cascade,
  user_id       uuid not null references public.profiles (id) on delete cascade,
  checked_in_at timestamptz not null default now(),
  source        text not null default 'app' check (source in ('app', 'widget', 'voice')),
  note          text default '' check (char_length(note) <= 500),
  -- one check-in per UTC day per user (immutable expression for uniqueness)
  checkin_date  date generated always as ((checked_in_at at time zone 'utc')::date) stored
);

create unique index daily_checkins_once_per_day on public.daily_checkins (user_id, checkin_date);

create index daily_checkins_family_idx on public.daily_checkins (family_id, checked_in_at desc);

create table public.care_requests (
  id           uuid primary key default gen_random_uuid(),
  family_id    uuid not null references public.families (id) on delete cascade,
  requested_by uuid not null references public.profiles (id) on delete cascade,
  request_type text not null check (request_type in ('call', 'medication', 'transportation', 'shopping', 'visit', 'general', 'custom')),
  details      text not null default '' check (char_length(details) <= 1000),
  status       text not null default 'open' check (status in ('open', 'claimed', 'resolved', 'cancelled')),
  claimed_by   uuid references public.profiles (id) on delete set null,
  resolved_at  timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create index care_requests_family_idx on public.care_requests (family_id, status, created_at desc);

alter table public.daily_checkins enable row level security;

alter table public.care_requests enable row level security;

-- check-ins: the parent writes their own; family members can read only when
-- their membership permission flag viewCheckins is enabled. No updates
-- (immutable record); users may delete their own.
create policy checkins_insert on public.daily_checkins
  for insert with check (user_id = auth.uid() and app.is_family_member(family_id));

create policy checkins_select on public.daily_checkins
  for select using (
    user_id = auth.uid()
    or (
      app.is_family_member(family_id)
      and (app.family_role(family_id) in ('owner', 'admin')
           or app.member_has_permission(family_id, 'viewCheckins'))
    )
  );

create policy checkins_delete on public.daily_checkins
  for delete using (user_id = auth.uid() or app.is_platform_admin());

-- care requests: parent creates for their family; family sees per permission;
-- requester / claimer / admins manage status.
create policy requests_insert on public.care_requests
  for insert with check (requested_by = auth.uid() and app.is_family_member(family_id));

create policy requests_select on public.care_requests
  for select using (
    app.is_family_member(family_id)
    and (
      requested_by = auth.uid()
      or claimed_by = auth.uid()
      or app.family_role(family_id) in ('owner', 'admin')
      or app.member_has_permission(family_id, 'viewRequests')
    )
  );

create policy requests_update on public.care_requests
  for update using (
    app.is_family_admin(family_id)
    or requested_by = auth.uid()
    or claimed_by = auth.uid()
  );

create policy requests_delete on public.care_requests
  for delete using (requested_by = auth.uid() or app.is_family_admin(family_id));

create trigger care_requests_set_updated_at
  before update on public.care_requests
  for each row execute function app.set_updated_at();

-- 0010_notifications.sql — notification history and per-user preferences.
-- Rows are created ONLY by server code (Edge Functions, service role);
-- clients read and mark-as-read their own notifications.

create table public.notifications (
  id           uuid primary key default gen_random_uuid(),
  family_id    uuid references public.families (id) on delete cascade,
  recipient_id uuid not null references public.profiles (id) on delete cascade,
  type         text not null check (type in (
                 'checkin_received', 'checkin_missing', 'checkin_reminder',
                 'care_request',
                 'invitation_accepted', 'system')),
  title        text not null check (char_length(title) <= 200),
  body         text not null default '' check (char_length(body) <= 1000),
  data         jsonb not null default '{}'::jsonb,
  deep_link    text,
  -- idempotency: server code sets a deterministic key to prevent duplicates
  dedupe_key   text,
  read_at      timestamptz,
  sent_at      timestamptz not null default now()
);

create unique index notifications_dedupe_idx
  on public.notifications (dedupe_key) where dedupe_key is not null;

create index notifications_recipient_idx
  on public.notifications (recipient_id, sent_at desc);

create table public.notification_preferences (
  user_id    uuid not null references public.profiles (id) on delete cascade,
  family_id  uuid not null references public.families (id) on delete cascade,
  prefs      jsonb not null default '{"push": true, "email": false, "quietHoursStart": "22:00", "quietHoursEnd": "08:00", "escalateAfterMinutes": 120}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (user_id, family_id)
);

alter table public.notifications enable row level security;

alter table public.notification_preferences enable row level security;

create policy notifications_select on public.notifications
  for select using (recipient_id = auth.uid());

create policy notifications_mark_read on public.notifications
  for update using (recipient_id = auth.uid());

-- no insert/delete policy: service role only

create policy notification_preferences_select on public.notification_preferences
  for select using (user_id = auth.uid());

create policy notification_preferences_upsert on public.notification_preferences
  for insert with check (user_id = auth.uid() and app.is_family_member(family_id));

create policy notification_preferences_update on public.notification_preferences
  for update using (user_id = auth.uid());

create trigger notification_preferences_set_updated_at
  before update on public.notification_preferences
  for each row execute function app.set_updated_at();

-- 0013_storage.sql — buckets and storage policies.
-- Path conventions:
--   family-media/{family_id}/...      (posts, memories; family-private)
--   avatars/{user_id}/...             (profile pictures; family-visible)
--   feedback-screenshots/{user_id}/... (optional bug screenshots)

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('family-media', 'family-media', false, 10485760,
   array['image/jpeg', 'image/png', 'image/webp', 'image/heic'])
on conflict (id) do update set file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('avatars', 'avatars', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists family_media_select on storage.objects;
create policy family_media_select on storage.objects
  for select using (
    bucket_id = 'family-media'
    and exists (
      select 1
      from public.post_media pm
      join public.family_posts p on p.id = pm.post_id and p.family_id = pm.family_id
      where pm.storage_path = name
        and app.can_view_post(p.id)
    )
  );

drop policy if exists family_media_insert on storage.objects;
create policy family_media_insert on storage.objects
  for insert
  with check (
    bucket_id = 'family-media'
    and array_length(storage.foldername(name), 1) = 2
    and exists (
      select 1
      from public.post_media pm
      join public.family_posts p
        on p.id = pm.post_id
       and p.family_id = pm.family_id
      where pm.storage_path = name
        and pm.family_id::text = (storage.foldername(name))[1]
        and pm.post_id::text = (storage.foldername(name))[2]
        and app.is_family_member(p.family_id)
        and (p.author_id = (select auth.uid()) or app.is_family_admin(p.family_id))
        and pm.mime_type = coalesce(metadata->>'mimetype', '')
        and case
          when coalesce(metadata->>'size', '') !~ '^[0-9]+$' then false
          when pm.media_type = 'image' then
            (metadata->>'size')::bigint between 1 and 10485760
          when pm.media_type = 'video' then
            (metadata->>'size')::bigint between 1 and 52428800
          when pm.media_type = 'audio' then
            (metadata->>'size')::bigint between 1 and 15728640
          else false
        end
    )
  );

drop policy if exists family_media_delete on storage.objects;
create policy family_media_delete on storage.objects
  for delete
  using (
    bucket_id = 'family-media'
    and exists (
      select 1
      from public.post_media pm
      join public.family_posts p
        on p.id = pm.post_id
       and p.family_id = pm.family_id
      where pm.storage_path = name
        and app.is_family_member(p.family_id)
        and (
          p.author_id = (select auth.uid())
          or app.is_family_admin(p.family_id)
        )
    )
  );

-- avatars: owner manages; readable by the owner and their family members
create policy avatars_select on storage.objects
  for select using (
    bucket_id = 'avatars'
    and (
      (storage.foldername(name))[1] = auth.uid()::text
      or exists (
        select 1
        from public.family_members mine
        join public.family_members theirs on mine.family_id = theirs.family_id
        where mine.user_id = auth.uid()
          and theirs.user_id = ((storage.foldername(name))[1])::uuid
      )
    )
  );

create policy avatars_insert on storage.objects
  for insert with check (
    bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy avatars_delete on storage.objects
  for delete using (
    bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text
  );

-- 0014_audit.sql — audit trail for sensitive changes. Written by triggers;
-- readable only by platform admins.

create table public.audit_logs (
  id         bigint generated always as identity primary key,
  actor_id   uuid references public.profiles (id) on delete set null,
  family_id  uuid,
  action     text not null,   -- 'insert' | 'update' | 'delete'
  entity     text not null,   -- table name
  entity_id  uuid,
  details    jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index audit_logs_entity_idx on public.audit_logs (entity, entity_id);

create index audit_logs_family_idx on public.audit_logs (family_id, created_at desc);

alter table public.audit_logs enable row level security;

create policy audit_admin_read on public.audit_logs
  for select using (app.is_platform_admin());

create or replace function app.audit_row()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_before jsonb := '{}'::jsonb;
  v_after jsonb := '{}'::jsonb;
  v_family uuid;
  v_entity_id uuid;
  v_changed_fields jsonb;
begin
  if tg_op <> 'INSERT' then
    v_before := to_jsonb(old);
  end if;
  if tg_op <> 'DELETE' then
    v_after := to_jsonb(new);
  end if;

  v_family := case tg_table_name
    when 'family_members' then coalesce(v_after ->> 'family_id', v_before ->> 'family_id')::uuid
    when 'family_invitations' then coalesce(v_after ->> 'family_id', v_before ->> 'family_id')::uuid
    else null
  end;

  if tg_table_name <> 'family_members' then
    v_entity_id := coalesce(v_after ->> 'id', v_before ->> 'id')::uuid;
  end if;

  select coalesce(jsonb_agg(k order by k), '[]'::jsonb)
    into v_changed_fields
  from jsonb_object_keys(v_before || v_after) as keys(k)
  where v_before -> k is distinct from v_after -> k;

  insert into public.audit_logs
    (actor_id, family_id, action, entity, entity_id, details)
  values (
    auth.uid(),
    v_family,
    lower(tg_op),
    tg_table_name,
    v_entity_id,
    jsonb_build_object('changed_fields', v_changed_fields)
  );

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

-- 0015_server_functions.sql — privileged workflows as server-side functions.
-- Clients call these via supabase.rpc(); all authorization happens here.

-- Create a family: caller becomes its owner.
create or replace function public.create_family(
  p_name text,
  p_timezone text default null
)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  v_family uuid;
begin
  if auth.uid() is null then
    raise exception 'authentication required';
  end if;
  if exists (
    select 1 from public.family_members where user_id = auth.uid()
  ) then
    -- a user may join several families over time, but creating is for a
    -- first family; extend in Phase 2 if multi-family is desired
    raise exception 'you already belong to a family';
  end if;

  insert into public.families (name, timezone)
  values (p_name, coalesce(p_timezone, 'America/New_York'))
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

-- Create an invitation; returns the RAW token (to embed in the invite link).
create or replace function public.create_invitation(
  p_family_id uuid,
  p_email citext,
  p_role public.family_member_role default 'member'
)
returns text
language plpgsql security definer set search_path = public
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

  -- replace any pending invitation for the same email
  update public.family_invitations
  set status = 'revoked'
  where family_id = p_family_id and email = p_email and status = 'pending';

  v_token := encode(gen_random_bytes(32), 'hex');
  insert into public.family_invitations (family_id, invited_by, email, token_hash, role)
  values (
    p_family_id,
    auth.uid(),
    p_email,
    encode(digest(v_token, 'sha256'), 'hex'),
    p_role
  );
  return v_token;
end;
$$;

-- Accept an invitation: must be signed in AS the invited email.
create or replace function public.accept_invitation(p_token text)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  v_invite public.family_invitations%rowtype;
begin
  if auth.uid() is null then
    raise exception 'authentication required';
  end if;

  select * into v_invite
  from public.family_invitations
  where token_hash = encode(digest(p_token, 'sha256'), 'hex')
    and status = 'pending'
  limit 1;

  if not found then
    raise exception 'invitation not found or no longer valid';
  end if;
  if v_invite.expires_at < now() then
    raise exception 'invitation expired';
  end if;
  if v_invite.email <> auth.email() then
    raise exception 'this invitation was sent to another email address';
  end if;

  insert into public.family_members (family_id, user_id, role, display_name, invited_by)
  values (
    v_invite.family_id,
    auth.uid(),
    v_invite.role,
    coalesce((select full_name from public.profiles where id = auth.uid()), ''),
    v_invite.invited_by
  )
  on conflict (family_id, user_id) do update
    set role = excluded.role, joined_at = now();

  update public.family_invitations
  set status = 'accepted', accepted_at = now()
  where id = v_invite.id;

  return v_invite.family_id;
end;
$$;

-- Revoke a pending invitation.
create or replace function public.revoke_invitation(p_invitation_id uuid)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  update public.family_invitations
  set status = 'revoked'
  where id = p_invitation_id
    and status = 'pending'
    and app.is_family_admin(family_id);
  if not found then
    raise exception 'invitation not found, already handled, or not an admin';
  end if;
end;
$$;

grant execute on function public.create_family(text, text) to authenticated;

grant execute on function public.create_invitation(uuid, citext, public.family_member_role) to authenticated;

grant execute on function public.accept_invitation(text) to authenticated;

grant execute on function public.revoke_invitation(uuid) to authenticated;

-- 0016_member_guard.sql — prevent privilege self-escalation (Phase 2).
-- The family_members UPDATE policy allows members to update their own row
-- (display name edits); this trigger ensures non-admins can never change
-- their own role, permissions or rotation position.

create or replace function app.family_members_guard_escalation()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if not (app.is_family_admin(old.family_id) or app.is_platform_admin()) then
    new.role           := old.role;
    new.permissions    := old.permissions;
    -- display_name remains editable by the member themself
  end if;
  return new;
end;
$$;

create trigger family_members_guard_escalation
  before update on public.family_members
  for each row execute function app.family_members_guard_escalation();

-- 0017_dashboard_coordination.sql — Phase 4 coordination engine.
-- The dashboard lets family helpers claim and resolve care requests.
-- 0005 only allowed admins, the requester and the claimer to update a
-- request, so a regular member with the viewRequests permission could SEE
-- "Mom needs a ride" but could never pick it up. Grant update rights to
-- members whose membership permission viewRequests is enabled.

-- Hardened after audit (see 0018 for the field-level guard):
-- * the viewRequests arm uses app.member_has_permission(), which takes the
--   target family explicitly — the old inline subquery bound `family_id`
--   to the inner fm row (always true), so a member's flag from one family
--   leaked into every other family they belong to.
-- * helpers may only pick up UNCLAIMED requests (claimed_by is null): the
--   requester and the current claimer keep their own arms below, and the
--   guard trigger in 0018 stops claim-stealing in with check as well.

drop policy requests_update on public.care_requests;
