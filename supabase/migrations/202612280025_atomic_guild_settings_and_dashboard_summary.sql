create or replace function public.save_guild_settings(
  target_guild_id uuid,
  guild_name text,
  guild_timezone text,
  schedule_changes jsonb,
  deleted_schedule_ids uuid[],
  role_changes jsonb,
  deleted_role_ids uuid[]
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  schedule jsonb;
  role jsonb;
  salary record;
  target_role_id uuid;
  existing_salary public.role_salaries%rowtype;
  normalized_name text;
  changed_at timestamptz := now();
begin
  if auth.uid() is null or target_guild_id is null or not public.is_guild_admin(target_guild_id) then
    raise exception 'Only guild admins can update guild settings';
  end if;

  normalized_name := btrim(guild_name);
  if normalized_name is null or char_length(normalized_name) < 2 or char_length(normalized_name) > 80 then
    raise exception 'Guild name must be between 2 and 80 characters';
  end if;
  if guild_timezone is null or guild_timezone not in ('Asia/Manila', 'Asia/Singapore', 'Asia/Hong_Kong', 'Asia/Tokyo', 'Asia/Seoul', 'UTC') then
    raise exception 'Choose a supported timezone';
  end if;
  if jsonb_typeof(schedule_changes) is distinct from 'array' or jsonb_typeof(role_changes) is distinct from 'array' then
    raise exception 'Schedules and roles must be arrays';
  end if;

  perform pg_advisory_xact_lock(hashtext(lower(normalized_name)));
  if exists (
    select 1 from public.guilds
    where id <> target_guild_id and lower(btrim(name)) = lower(normalized_name)
  ) then
    raise exception 'A guild with this name already exists';
  end if;

  if exists (
    select 1
    from jsonb_to_recordset(schedule_changes) as s(
      id uuid,
      war_type public.war_type,
      day_of_week smallint,
      start_time time,
      end_time time
    )
    where s.war_type is null
      or s.day_of_week is null
      or s.day_of_week not between 0 and 6
      or s.start_time is null
      or s.end_time is null
      or s.end_time <= s.start_time
  ) then
    raise exception 'Each war schedule must have a valid day and an end time later than its start time';
  end if;
  if exists (
    select id from jsonb_to_recordset(schedule_changes) as s(id uuid)
    where id is not null
    group by id having count(*) > 1
  ) then
    raise exception 'A schedule was included more than once';
  end if;
  if exists (
    select 1
    from jsonb_to_recordset(schedule_changes) as s(id uuid)
    where s.id is not null and s.id = any(coalesce(deleted_schedule_ids, '{}'))
  ) then
    raise exception 'A schedule cannot be updated and deleted in the same save';
  end if;
  if exists (
    select 1
    from jsonb_to_recordset(schedule_changes) as s(id uuid)
    where s.id is not null
      and not exists (select 1 from public.war_schedules ws where ws.id = s.id and ws.guild_id = target_guild_id)
  ) then
    raise exception 'A schedule does not belong to this guild';
  end if;
  if cardinality(coalesce(deleted_schedule_ids, '{}')) <>
     (select count(distinct id) from unnest(coalesce(deleted_schedule_ids, '{}')) as ids(id)) then
    raise exception 'A schedule was marked for deletion more than once';
  end if;
  if exists (
    select 1 from unnest(coalesce(deleted_schedule_ids, '{}')) as ids(id)
    where not exists (select 1 from public.war_schedules ws where ws.id = ids.id and ws.guild_id = target_guild_id)
  ) then
    raise exception 'A deleted schedule does not belong to this guild';
  end if;

  if exists (
    select 1
    from jsonb_to_recordset(role_changes) as r(id uuid, name text, salaries jsonb)
    where nullif(btrim(r.name), '') is null
      or jsonb_typeof(r.salaries) is distinct from 'array'
  ) then
    raise exception 'Each role needs a name and a salary array';
  end if;
  if exists (
    select lower(btrim(name))
    from jsonb_to_recordset(role_changes) as r(id uuid, name text)
    group by lower(btrim(name)) having count(*) > 1
  ) then
    raise exception 'Role names must be unique';
  end if;
  if exists (
    select 1
    from jsonb_to_recordset(role_changes) as r(id uuid, name text)
    join public.guild_roles gr
      on gr.guild_id = target_guild_id
      and gr.deleted_at is null
      and lower(btrim(gr.name)) = lower(btrim(r.name))
      and gr.id is distinct from r.id
      and not (gr.id = any(coalesce(deleted_role_ids, '{}')))
  ) then
    raise exception 'A role with this name already exists';
  end if;
  if exists (
    select 1
    from jsonb_to_recordset(role_changes) as r(id uuid, name text)
    where r.id is not null
      and not exists (select 1 from public.guild_roles gr where gr.id = r.id and gr.guild_id = target_guild_id and gr.deleted_at is null)
  ) then
    raise exception 'A role does not belong to this guild or is already deleted';
  end if;
  if exists (
    select 1
    from unnest(coalesce(deleted_role_ids, '{}')) as ids(id)
    where not exists (select 1 from public.guild_roles gr where gr.id = ids.id and gr.guild_id = target_guild_id and gr.deleted_at is null)
  ) then
    raise exception 'A deleted role does not belong to this guild or is already deleted';
  end if;
  if cardinality(coalesce(deleted_role_ids, '{}')) <>
     (select count(distinct id) from unnest(coalesce(deleted_role_ids, '{}')) as ids(id)) then
    raise exception 'A role was marked for deletion more than once';
  end if;
  if exists (
    select 1
    from jsonb_to_recordset(role_changes) as r(id uuid)
    where r.id is not null and r.id = any(coalesce(deleted_role_ids, '{}'))
  ) then
    raise exception 'A role cannot be updated and deleted in the same save';
  end if;
  if exists (
    select 1
    from jsonb_to_recordset(role_changes) as r(id uuid, salaries jsonb)
    cross join lateral jsonb_to_recordset(r.salaries) as s(war_type public.war_type, win_amount numeric, lose_amount numeric)
    where s.war_type is null
      or s.win_amount is null or s.lose_amount is null
      or s.win_amount < 0 or s.lose_amount < 0
  ) then
    raise exception 'Salary amounts must be zero or greater';
  end if;
  if exists (
    select r.id, s.war_type
    from jsonb_to_recordset(role_changes) as r(id uuid, salaries jsonb)
    cross join lateral jsonb_to_recordset(r.salaries) as s(war_type public.war_type)
    group by r.id, s.war_type having count(*) > 1
  ) then
    raise exception 'A role can have only one salary for each war type';
  end if;

  update public.guilds
  set name = normalized_name, timezone = guild_timezone
  where id = target_guild_id;

  delete from public.war_schedules
  where guild_id = target_guild_id and id = any(coalesce(deleted_schedule_ids, '{}'));

  for schedule in select value from jsonb_array_elements(schedule_changes)
  loop
    if nullif(schedule->>'id', '') is null then
      insert into public.war_schedules(guild_id, war_type, day_of_week, start_time, end_time, enabled)
      values (
        target_guild_id,
        (schedule->>'war_type')::public.war_type,
        (schedule->>'day_of_week')::smallint,
        (schedule->>'start_time')::time,
        (schedule->>'end_time')::time,
        true
      );
    else
      update public.war_schedules
      set war_type = (schedule->>'war_type')::public.war_type,
          day_of_week = (schedule->>'day_of_week')::smallint,
          start_time = (schedule->>'start_time')::time,
          end_time = (schedule->>'end_time')::time,
          enabled = true
      where id = (schedule->>'id')::uuid and guild_id = target_guild_id;
    end if;
  end loop;

  update public.guild_roles
  set deleted_at = changed_at
  where guild_id = target_guild_id
    and id = any(coalesce(deleted_role_ids, '{}'))
    and deleted_at is null;

  for role in select value from jsonb_array_elements(role_changes)
  loop
    if nullif(role->>'id', '') is null then
      insert into public.guild_roles(guild_id, name)
      values (target_guild_id, btrim(role->>'name'))
      returning id into target_role_id;
    else
      target_role_id := (role->>'id')::uuid;
      update public.guild_roles
      set name = btrim(role->>'name')
      where id = target_role_id and guild_id = target_guild_id and deleted_at is null;
    end if;

    for salary in
      select s.war_type, s.win_amount, s.lose_amount
      from jsonb_to_recordset(role->'salaries') as s(
        war_type public.war_type,
        win_amount numeric,
        lose_amount numeric
      )
    loop
      select * into existing_salary
      from public.role_salaries rs
      where rs.guild_role_id = target_role_id
        and rs.war_type = salary.war_type
        and rs.effective_to is null
      order by rs.effective_from desc
      limit 1
      for update;

      if not found
        or existing_salary.win_amount <> salary.win_amount
        or existing_salary.lose_amount <> salary.lose_amount then
        update public.role_salaries
        set effective_to = changed_at
        where guild_role_id = target_role_id
          and war_type = salary.war_type
          and effective_to is null;

        insert into public.role_salaries(guild_role_id, war_type, win_amount, lose_amount, effective_from)
        values (target_role_id, salary.war_type, salary.win_amount, salary.lose_amount, changed_at);
      end if;
    end loop;
  end loop;
end;
$$;

revoke all on function public.save_guild_settings(uuid, text, text, jsonb, uuid[], jsonb, uuid[]) from public;
grant execute on function public.save_guild_settings(uuid, text, text, jsonb, uuid[], jsonb, uuid[]) to authenticated;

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
