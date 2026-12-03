alter table public.coop_master_groups add column protection jsonb;

create or replace function public.advance_coop_master_run(
  target_group_id uuid, run_result text, use_fairy boolean, expected_updated_at timestamptz
) returns void language plpgsql security definer set search_path = '' as $$
declare
  g public.coop_master_groups%rowtype;
  heroes text[];
  roster text;
  streaks jsonb;
  protected_level integer;
  streak integer;
  completed jsonb;
  player record;
  player_heroes jsonb;
  all_done boolean := true;
  won boolean;
  fairy_used boolean;
  next_level integer;
  entry jsonb;
begin
  g := public.lock_coop_master(target_group_id, expected_updated_at);
  if jsonb_typeof(g.active_attempt->'assignments') is distinct from 'object' then
    raise exception 'STALE_RUN';
  end if;
  if run_result is null or run_result not in ('win', 'lose') then
    raise exception 'Invalid result';
  end if;
  won := run_result = 'win';
  select array_agg(id order by id collate "C") into heroes from public.characters where active;
  if heroes is null then raise exception 'No active characters'; end if;
  roster := array_to_string(heroes, ',');
  completed := coalesce(g.active_attempt->'completed', '{}'::jsonb);
  if won then
    for player in select user_id::text as id from public.coop_master_group_members
                  where group_id = target_group_id and status = 'accepted' loop
      player_heroes := coalesce(completed->player.id, '[]'::jsonb)
                       || jsonb_build_array(g.active_attempt->'assignments'->>player.id);
      completed := jsonb_set(completed, array[player.id], player_heroes);
      all_done := all_done and (player_heroes ?& heroes);
    end loop;
    if not all_done then
      update public.coop_master_groups
      set active_attempt = jsonb_set(jsonb_set(g.active_attempt, '{completed}', completed), '{assignments}', 'null')
      where id = target_group_id;
      return;
    end if;
  end if;

  if g.protection->>'roster' = roster then
    protected_level := (g.protection->>'floor')::integer;
    streaks := g.protection->'streaks';
  else
    protected_level := 1;
    streaks := '{}'::jsonb;
  end if;
  streak := case when won then coalesce((streaks->>g.current_ascension::text)::integer, 0) + 1 else 0 end;
  streaks := jsonb_set(streaks, array[g.current_ascension::text], to_jsonb(streak));
  if streak >= 5 and g.current_ascension < 10 then
    protected_level := greatest(protected_level, g.current_ascension + 1);
  elsif streak >= 3 then
    protected_level := greatest(protected_level, g.current_ascension);
  end if;

  fairy_used := not won and coalesce(use_fairy, false) and g.fairies > 0
                and g.mode = 'normal' and g.current_ascension > protected_level;
  next_level := case when g.mode = 'master' then 10
                     when won then least(10, g.current_ascension + 1)
                     when fairy_used then g.current_ascension
                     else greatest(protected_level, g.current_ascension - 1) end;
  entry := jsonb_build_object(
    'id', g.active_attempt->>'id', 'ascension', g.current_ascension, 'completed', completed,
    'lostAssignments', case when not won then g.active_attempt->'assignments' end,
    'fairyUsed', fairy_used, 'successful', won,
    'startedAt', g.active_attempt->>'startedAt', 'finishedAt', now()
  );
  update public.coop_master_groups
  set active_attempt = null, history = jsonb_build_array(entry) || history,
      current_ascension = next_level, max_ascension = greatest(max_ascension, next_level),
      fairies = fairies + case when won then 1 when fairy_used then -1 else 0 end,
      completed_a10_once = completed_a10_once or (won and g.current_ascension = 10),
      protection = jsonb_build_object('roster', roster, 'floor', protected_level, 'streaks', streaks)
  where id = target_group_id;
end $$;
