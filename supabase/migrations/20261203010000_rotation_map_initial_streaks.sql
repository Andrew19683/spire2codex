-- Seed only levels without a recorded result. Explicit losses (zero) win.
with catalog as (
  select string_agg(id, ',' order by id collate "C") as roster from public.characters where active
)
update public.coop_master_groups g
set protection = jsonb_build_object(
  'roster', catalog.roster,
  'floor', coalesce((g.protection->>'floor')::integer, 1),
  'streaks', coalesce((select jsonb_object_agg(n::text, 1) from generate_series(1, g.current_ascension - 1) n), '{}'::jsonb)
            || coalesce(g.protection->'streaks', '{}'::jsonb)
), updated_at = clock_timestamp()
from catalog
where g.initialized and g.mode = 'normal' and catalog.roster is not null
  and (g.protection is null or g.protection->>'roster' = catalog.roster);

with catalog as (
  select string_agg(id, ',' order by id collate "C") as roster from public.characters where active
), rotations as (
  select user_id, data->'masterRotation' as rotation from public.user_data
)
update public.user_data u
set data = jsonb_set(u.data, '{masterRotation,protection}', jsonb_build_object(
  'roster', catalog.roster,
  'floor', coalesce((r.rotation#>>'{protection,floor}')::integer, 1),
  'streaks', coalesce((select jsonb_object_agg(n::text, 1)
                       from generate_series(1, (r.rotation->>'currentAscension')::integer - 1) n), '{}'::jsonb)
            || coalesce(r.rotation#>'{protection,streaks}', '{}'::jsonb)
)), updated_at = clock_timestamp()
from rotations r cross join catalog
where u.user_id = r.user_id and u.data->'masterRotation' = r.rotation
  and r.rotation->>'initialized' = 'true' and r.rotation->>'mode' = 'normal'
  and catalog.roster is not null
  and (r.rotation->'protection' is null or r.rotation#>>'{protection,roster}' = catalog.roster);
