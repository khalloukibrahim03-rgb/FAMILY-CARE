-- 0069_mvp_image_only_media.sql
-- Enforce Council photo-only uploads for the first-20-family pilot.
-- Video and voice are denied at both the metadata and Storage boundaries.

update storage.buckets
set allowed_mime_types = array[
  'image/jpeg', 'image/png', 'image/webp', 'image/heic'
]
where id = 'family-media';

-- No memory media can be uploaded while Memories are outside the pilot.
drop policy if exists family_media_memory_insert on storage.objects;

-- Reject non-image metadata even when a client bypasses the UI feature flags.
-- Preserve the per-post advisory lock and six-item limit from migration 0047.
create or replace function app.validate_post_media_upload_metadata()
returns trigger
language plpgsql
set search_path = pg_catalog, public
as $$
declare
  v_count integer;
begin
  if new.media_type <> 'image' then
    raise exception using errcode = '23514', message = 'post_media_mvp_image_only';
  end if;

  if new.mime_type not in (
    'image/jpeg', 'image/png', 'image/webp', 'image/heic'
  ) then
    raise exception using errcode = '23514', message = 'post_media_mime_type_invalid';
  end if;

  if new.duration_seconds is not null then
    raise exception using errcode = '23514', message = 'post_media_duration_not_supported';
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
