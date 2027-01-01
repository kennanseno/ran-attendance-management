create or replace function public.get_dashboard_insights(target_guild_id uuid)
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

  with attendance_windows as (
    select
      count(ar.id) filter (
        where ws.starts_at >= now() - interval '30 days'
          and ws.starts_at <= now()
      )::integer as recent_total_records,
      count(ar.id) filter (
        where ws.starts_at >= now() - interval '30 days'
          and ws.starts_at <= now()
          and ar.status = 'present'
      )::integer as recent_present_records,
      count(ar.id) filter (
        where ws.starts_at >= now() - interval '60 days'
          and ws.starts_at < now() - interval '30 days'
      )::integer as previous_total_records,
      count(ar.id) filter (
        where ws.starts_at >= now() - interval '60 days'
          and ws.starts_at < now() - interval '30 days'
          and ar.status = 'present'
      )::integer as previous_present_records
    from public.attendance_records ar
    join public.war_sessions ws
      on ws.id = ar.session_id
      and ws.guild_id = target_guild_id
      and ws.status = 'completed'
    where ar.guild_id = target_guild_id
      and ws.starts_at >= now() - interval '60 days'
      and ws.starts_at <= now()
  ),
  attendance_totals as (
    select ar.member_id, sum(ar.salary_snapshot) as earned
    from public.attendance_records ar
    where ar.guild_id = target_guild_id
      and ar.status = 'present'
    group by ar.member_id
  ),
  payment_totals as (
    select p.member_id, sum(p.amount) as paid
    from public.member_salary_payments p
    where p.guild_id = target_guild_id
    group by p.member_id
  ),
  member_balances as (
    select
      m.id,
      m.display_name,
      m.status::text as status,
      greatest(coalesce(attendance.earned, 0) - coalesce(payments.paid, 0), 0) as total_salary_payable
    from public.members m
    left join attendance_totals attendance on attendance.member_id = m.id
    left join payment_totals payments on payments.member_id = m.id
    where m.guild_id = target_guild_id
      and m.status in ('active', 'inactive')
  ),
  attendance_leaders as (
    select
      m.id,
      m.display_name,
      m.status::text as status,
      count(ar.id)::integer as attended_count
    from public.members m
    join public.attendance_records ar
      on ar.member_id = m.id
      and ar.guild_id = target_guild_id
      and ar.status = 'present'
    join public.war_sessions ws
      on ws.id = ar.session_id
      and ws.guild_id = target_guild_id
      and ws.status = 'completed'
    where m.guild_id = target_guild_id
      and m.status in ('active', 'inactive')
    group by m.id
  )
  select jsonb_build_object(
    'attendanceRecordCount', attendance_windows.recent_total_records,
    'attendedRecordCount', attendance_windows.recent_present_records,
    'attendanceRate', case
      when attendance_windows.recent_total_records = 0 then null
      else round(
        attendance_windows.recent_present_records::numeric * 100
        / attendance_windows.recent_total_records,
        1
      )
    end,
    'previousAttendanceRecordCount', attendance_windows.previous_total_records,
    'previousAttendedRecordCount', attendance_windows.previous_present_records,
    'previousAttendanceRate', case
      when attendance_windows.previous_total_records = 0 then null
      else round(
        attendance_windows.previous_present_records::numeric * 100
        / attendance_windows.previous_total_records,
        1
      )
    end,
    'topSalaryPayable', case when public.is_guild_admin(target_guild_id) then coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', id,
        'display_name', display_name,
        'status', status,
        'amount', total_salary_payable
      ) order by total_salary_payable desc, display_name asc, id asc)
      from (
        select id, display_name, status, total_salary_payable
        from member_balances
        where total_salary_payable > 0
        order by total_salary_payable desc, display_name asc, id asc
        limit 5
      ) top_members
    ), '[]'::jsonb) else '[]'::jsonb end,
    'mostPresentMembers', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', id,
        'display_name', display_name,
        'status', status,
        'attended_count', attended_count
      ) order by attended_count desc, display_name asc, id asc)
      from (
        select id, display_name, status, attended_count
        from attendance_leaders
        order by attended_count desc, display_name asc, id asc
        limit 5
      ) top_attendees
    ), '[]'::jsonb)
  )
  into result
  from attendance_windows;

  return result;
end;
$$;

revoke all on function public.get_dashboard_insights(uuid) from public;
grant execute on function public.get_dashboard_insights(uuid) to authenticated;

notify pgrst, 'reload schema';
