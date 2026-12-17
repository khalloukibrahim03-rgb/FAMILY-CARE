-- app.set_updated_at only calls now(); pin its search_path (security advisor).
alter function app.set_updated_at() set search_path = pg_catalog;
