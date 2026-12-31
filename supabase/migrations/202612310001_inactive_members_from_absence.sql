create or replace function public.get_absent_members_for_review(target_guild_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  result jsonb;
begin
  if auth.uid() is null or target_guild_id is null or not public.is_guild_admin(target_guild_id) then
    raise exception 'Only guild admins can review inactive member candidates';
  end if;

  with latest_attendance as (
    select distinct on (m.id)
      m.id,
      m.display_name,
      ar.status as attendance_status,
      ws.starts_at
    from public.members m
    join public.attendance_records ar
      on ar.member_id = m.id and ar.guild_id = target_guild_id
    join public.war_sessions ws
      on ws.id = ar.session_id and ws.guild_id = target_guild_id
    where m.guild_id = target_guild_id
      and m.status = 'active'
      and ws.status = 'completed'
    order by m.id, ws.starts_at desc, ws.id desc
  )
  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', id,
      'display_name', display_name,
      'last_absent_at', starts_at
    )
    order by starts_at desc, display_name
  ), '[]'::jsonb)
  into result
  from latest_attendance
  where attendance_status = 'absent'
    and starts_at <= now() - interval '14 days';

  return result;
end;
$$;

create or replace function public.mark_absent_members_inactive(
  target_guild_id uuid,
  target_member_ids uuid[]
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  result jsonb;
begin
  if auth.uid() is null or target_guild_id is null or not public.is_guild_admin(target_guild_id) then
    raise exception 'Only guild admins can mark members inactive';
  end if;

  with latest_attendance as (
    select distinct on (m.id)
      m.id,
      ar.status as attendance_status,
      ws.starts_at
    from public.members m
    join public.attendance_records ar
      on ar.member_id = m.id and ar.guild_id = target_guild_id
    join public.war_sessions ws
      on ws.id = ar.session_id and ws.guild_id = target_guild_id
    where m.guild_id = target_guild_id
      and m.status = 'active'
      and m.id = any(coalesce(target_member_ids, '{}'::uuid[]))
      and ws.status = 'completed'
    order by m.id, ws.starts_at desc, ws.id desc
  ),
  eligible_members as (
    select id
    from latest_attendance
    where attendance_status = 'absent'
      and starts_at <= now() - interval '14 days'
  ),
  updated_members as (
    update public.members m
    set status = 'inactive',
        updated_at = now()
    from eligible_members eligible
    where m.id = eligible.id
      and m.guild_id = target_guild_id
      and m.status = 'active'
    returning m.id, m.display_name
  )
  select coalesce(jsonb_agg(
    jsonb_build_object('id', id, 'display_name', display_name)
    order by display_name
  ), '[]'::jsonb)
  into result
  from updated_members;

  return result;
end;
$$;

revoke all on function public.get_absent_members_for_review(uuid) from public;
grant execute on function public.get_absent_members_for_review(uuid) to authenticated;
revoke all on function public.mark_absent_members_inactive(uuid, uuid[]) from public;
grant execute on function public.mark_absent_members_inactive(uuid, uuid[]) to authenticated;

notify pgrst, 'reload schema';
