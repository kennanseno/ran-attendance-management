create or replace function public.get_dashboard_summary(target_guild_id uuid)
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

  with member_count as (
    select count(*)::integer as value
    from public.members
    where guild_id = target_guild_id and status = 'active'
  ),
  session_counts as (
    select
      count(*) filter (where war_type = 'CW')::integer as cw,
      count(*) filter (where war_type = 'TW')::integer as tw
    from public.war_sessions
    where guild_id = target_guild_id
  ),
  member_balances as (
    select m.id,
      coalesce(sum(ar.salary_snapshot) filter (where ar.status in ('present', 'late')), 0)
      - coalesce((
        select sum(p.amount)
        from public.member_salary_payments p
        where p.member_id = m.id and p.guild_id = target_guild_id
      ), 0) as balance
    from public.members m
    left join public.attendance_records ar
      on ar.member_id = m.id and ar.guild_id = target_guild_id
    where m.guild_id = target_guild_id
    group by m.id
  ),
  recent_sessions as (
    select
      ws.id,
      ws.war_type,
      ws.starts_at,
      count(ar.id) filter (where ar.status in ('present', 'late'))::integer as attended_count,
      coalesce(sum(ar.salary_snapshot) filter (where ar.status in ('present', 'late')), 0) as salary_total
    from public.war_sessions ws
    left join public.attendance_records ar
      on ar.session_id = ws.id and ar.guild_id = target_guild_id
    where ws.guild_id = target_guild_id and ws.status = 'completed'
    group by ws.id
    order by ws.starts_at desc, ws.id desc
    limit 5
  )
  select jsonb_build_object(
    'memberCount', (select value from member_count),
    'cwCount', (select cw from session_counts),
    'twCount', (select tw from session_counts),
    'totalSalaryPaid', coalesce((
      select sum(p.amount)
      from public.member_salary_payments p
      where p.guild_id = target_guild_id
    ), 0),
    'totalSalaryPayable', coalesce((select sum(greatest(balance, 0)) from member_balances), 0),
    'recentSessions', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', id,
        'war_type', war_type,
        'starts_at', starts_at,
        'attended_count', attended_count,
        'salary_total', salary_total
      ) order by starts_at desc, id desc)
      from recent_sessions
    ), '[]'::jsonb)
  ) into result;

  return result;
end;
$$;

revoke all on function public.get_dashboard_summary(uuid) from public;
grant execute on function public.get_dashboard_summary(uuid) to authenticated;

notify pgrst, 'reload schema';
