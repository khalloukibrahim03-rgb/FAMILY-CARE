-- 0068_mvp_family_event_notifications.sql
-- Populate the in-app inbox for events enabled in the first-20-family MVP.
-- Push and email delivery remain deliberately out of scope.

create or replace function app.notify_daily_checkin()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  insert into public.notifications (
    family_id, recipient_id, type, title, body, data, deep_link, dedupe_key
  )
  select
    new.family_id, fm.user_id, 'checkin_received', 'Daily check-in', '',
    jsonb_build_object('checkin_id', new.id), '/',
    'checkin:' || new.id::text || ':' || fm.user_id::text
  from public.family_members fm
  where fm.family_id = new.family_id
    and fm.user_id <> new.user_id
    and (
      fm.role in ('owner', 'admin')
      or fm.permissions @> '{"viewCheckins": true}'::jsonb
    )
  on conflict (dedupe_key) where dedupe_key is not null do nothing;
  return new;
end;
$$;

create or replace function app.notify_care_request()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  insert into public.notifications (
    family_id, recipient_id, type, title, body, data, deep_link, dedupe_key
  )
  select
    new.family_id, fm.user_id, 'care_request', 'A family member needs help', '',
    jsonb_build_object('request_id', new.id), '/',
    'care-request:' || new.id::text || ':' || fm.user_id::text
  from public.family_members fm
  where fm.family_id = new.family_id
    and fm.user_id <> new.requested_by
    and (
      fm.role in ('owner', 'admin')
      or fm.permissions @> '{"viewRequests": true}'::jsonb
    )
  on conflict (dedupe_key) where dedupe_key is not null do nothing;
  return new;
end;
$$;

create or replace function app.notify_family_post()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  insert into public.notifications (
    family_id, recipient_id, type, title, body, data, deep_link, dedupe_key
  )
  select
    new.family_id, fm.user_id, 'family_event', 'A new family post', '',
    jsonb_build_object('post_id', new.id), '/council',
    'family-post:' || new.id::text || ':' || fm.user_id::text
  from public.family_members fm
  where fm.family_id = new.family_id
    and fm.user_id <> new.author_id
    and (
      new.visibility = 'family'::public.post_visibility
      or fm.role in ('owner', 'admin')
    )
  on conflict (dedupe_key) where dedupe_key is not null do nothing;
  return new;
end;
$$;

create or replace function app.notify_post_comment()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_author_id uuid;
  v_family_id uuid;
begin
  select p.author_id, p.family_id
    into v_author_id, v_family_id
  from public.family_posts p
  where p.id = new.post_id;

  -- A former member must not receive new notifications about a family post.
  if v_author_id is not null
     and v_author_id <> new.author_id
     and exists (
       select 1 from public.family_members fm
       where fm.family_id = v_family_id and fm.user_id = v_author_id
     ) then
    insert into public.notifications (
      family_id, recipient_id, type, title, body, data, deep_link, dedupe_key
    ) values (
      v_family_id, v_author_id, 'family_event',
      'A family member commented on your post', '',
      jsonb_build_object('post_id', new.post_id, 'comment_id', new.id),
      '/council',
      'post-comment:' || new.id::text || ':' || v_author_id::text
    ) on conflict (dedupe_key) where dedupe_key is not null do nothing;
  end if;
  return new;
end;
$$;

create or replace function app.notify_post_reaction()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_author_id uuid;
  v_family_id uuid;
begin
  select p.author_id, p.family_id
    into v_author_id, v_family_id
  from public.family_posts p
  where p.id = new.post_id;

  -- A former member must not receive new notifications about a family post.
  if v_author_id is not null
     and v_author_id <> new.user_id
     and exists (
       select 1 from public.family_members fm
       where fm.family_id = v_family_id and fm.user_id = v_author_id
     ) then
    insert into public.notifications (
      family_id, recipient_id, type, title, body, data, deep_link, dedupe_key
    ) values (
      v_family_id, v_author_id, 'family_event',
      'A family member reacted to your post', '',
      jsonb_build_object('post_id', new.post_id), '/council',
      'post-reaction:' || new.post_id::text || ':' || new.user_id::text || ':' || new.reaction
    ) on conflict (dedupe_key) where dedupe_key is not null do nothing;
  end if;
  return new;
end;
$$;

revoke all on function app.notify_daily_checkin() from public, anon, authenticated;
revoke all on function app.notify_care_request() from public, anon, authenticated;
revoke all on function app.notify_family_post() from public, anon, authenticated;
revoke all on function app.notify_post_comment() from public, anon, authenticated;
revoke all on function app.notify_post_reaction() from public, anon, authenticated;

drop trigger if exists daily_checkins_notify_family on public.daily_checkins;
create trigger daily_checkins_notify_family
  after insert on public.daily_checkins
  for each row execute function app.notify_daily_checkin();

drop trigger if exists care_requests_notify_family on public.care_requests;
create trigger care_requests_notify_family
  after insert on public.care_requests
  for each row execute function app.notify_care_request();

drop trigger if exists family_posts_notify_family on public.family_posts;
create trigger family_posts_notify_family
  after insert on public.family_posts
  for each row execute function app.notify_family_post();

drop trigger if exists post_comments_notify_author on public.post_comments;
create trigger post_comments_notify_author
  after insert on public.post_comments
  for each row execute function app.notify_post_comment();

drop trigger if exists post_reactions_notify_author on public.post_reactions;
create trigger post_reactions_notify_author
  after insert on public.post_reactions
  for each row execute function app.notify_post_reaction();
