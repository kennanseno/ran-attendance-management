create or replace function public.get_dashboard_session_results(target_guild_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  result jsonb;
begin
  if auth.uid() is null or target_guild_id is null or not public.is_guild_member(target_guild_id) then
    raise exception 'You are not a member of this guild';
  end if;

  select jsonb_build_object(
    'cwWins', count(*) filter (where war_type = 'CW' and war_result = 'win')::integer,
    'cwLosses', count(*) filter (where war_type = 'CW' and war_result = 'lose')::integer,
    'twWins', count(*) filter (where war_type = 'TW' and war_result = 'win')::integer,
    'twLosses', count(*) filter (where war_type = 'TW' and war_result = 'lose')::integer
  )
  into result
  from public.war_sessions
  where guild_id = target_guild_id;

  return result;
end;
$$;

revoke all on function public.get_dashboard_session_results(uuid) from public;
grant execute on function public.get_dashboard_session_results(uuid) to authenticated;

notify pgrst, 'reload schema';
