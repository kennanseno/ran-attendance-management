drop function if exists public.import_war_attendance(uuid, war_type, timestamptz, timestamptz, text, jsonb);
drop function if exists public.import_war_attendance(uuid, war_type, timestamptz, timestamptz, jsonb);

create or replace function public.import_war_attendance(
  target_guild_id uuid,
  input_war_type war_type,
  session_starts_at timestamptz,
  session_ends_at timestamptz,
  war_result text,
  entries jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  session_id uuid;
  entry jsonb;
  target_member_id uuid;
  target_role_id uuid;
  imported_name text;
  normalized_name text;
  role_name text;
  salary numeric;
  attendance_status_value attendance_status;
  added_count integer := 0;
  updated_count integer := 0;
  skipped_count integer := 0;
  existed_before boolean := false;
  existing_attendance attendance_records%rowtype;
begin
  if not is_guild_admin(target_guild_id) then
    raise exception 'Only guild admins can import attendance';
  end if;

  if session_ends_at <= session_starts_at then
    raise exception 'War end time must be after start time';
  end if;

  if war_result not in ('win', 'lose') then
    raise exception 'War result must be win or lose';
  end if;

  if entries is null or jsonb_typeof(entries) <> 'array' or jsonb_array_length(entries) = 0 then
    raise exception 'At least one attendance entry is required';
  end if;

  select ws.id into session_id
  from public.war_sessions ws
  where ws.guild_id = target_guild_id
    and ws.war_type = input_war_type
    and ws.starts_at = session_starts_at
    and ws.ends_at = session_ends_at
    and ws.status <> 'cancelled'
  limit 1;

  if session_id is not null then
    existed_before := true;
    update public.war_sessions ws
    set war_result = war_result, status = 'completed', updated_at = now()
    where ws.id = session_id;
  else
    insert into public.war_sessions (
      guild_id, war_type, status, starts_at, ends_at, war_result, created_by
    ) values (
      target_guild_id, input_war_type, 'completed', session_starts_at, session_ends_at, war_result, auth.uid()
    ) returning id into session_id;
  end if;

  for entry in select * from jsonb_array_elements(entries)
  loop
    imported_name := btrim(entry ->> 'name');
    if imported_name = '' then
      raise exception 'Attendance names cannot be empty';
    end if;

    normalized_name := lower(regexp_replace(imported_name, '\\s+', ' ', 'g'));
    target_member_id := nullif(entry ->> 'member_id', '')::uuid;
    target_role_id := nullif(entry ->> 'role_id', '')::uuid;

    if target_member_id is null then
      if target_role_id is null then
        raise exception 'New member % requires a role', imported_name;
      end if;

      select m.id into target_member_id
      from public.members m
      where m.guild_id = target_guild_id
        and m.normalized_name = normalized_name
        and m.status = 'active'
      limit 1;

      if target_member_id is null then
        insert into public.members (guild_id, display_name, normalized_name, guild_role_id, status)
        values (target_guild_id, imported_name, normalized_name, target_role_id, 'active')
        returning id into target_member_id;
      end if;

      insert into public.member_name_aliases (member_id, original_name, normalized_name)
      values (target_member_id, imported_name, normalized_name)
      on conflict do nothing;
    else
      if not exists (
        select 1 from public.members m
        where m.id = target_member_id and m.guild_id = target_guild_id and m.status = 'active'
      ) then
        raise exception 'Member does not belong to this guild';
      end if;

      select m.guild_role_id into target_role_id
      from public.members m where m.id = target_member_id;

      insert into public.member_name_aliases (member_id, original_name, normalized_name)
      values (target_member_id, imported_name, normalized_name)
      on conflict do nothing;
    end if;

    select gr.name into role_name
    from public.guild_roles gr
    where gr.id = target_role_id
      and gr.guild_id = target_guild_id
      and gr.deleted_at is null;

    select case
      when war_result = 'win' then rs.win_amount
      else rs.lose_amount
    end
      into salary
    from public.role_salaries rs
    where rs.guild_role_id = target_role_id
      and rs.war_type = input_war_type
      and rs.effective_from <= session_starts_at
      and (rs.effective_to is null or rs.effective_to >= session_starts_at)
    order by rs.effective_from desc
    limit 1;

    salary := coalesce(salary, 0);
    attendance_status_value := coalesce((entry ->> 'status')::attendance_status, 'present');

    select ar.* into existing_attendance
    from public.attendance_records ar
    where ar.session_id = session_id and ar.member_id = target_member_id;

    if existing_attendance.id is not null then
      if existing_attendance.status = attendance_status_value
        and existing_attendance.role_id = target_role_id
        and existing_attendance.salary_snapshot = salary
      then
        skipped_count := skipped_count + 1;
      else
        update public.attendance_records ar
        set status = attendance_status_value,
            role_id = target_role_id,
            role_name_snapshot = role_name,
            salary_snapshot = salary,
            original_import_name = imported_name,
            created_by = auth.uid()
        where ar.session_id = session_id and ar.member_id = target_member_id;
        updated_count := updated_count + 1;
      end if;
    else
      insert into public.attendance_records (
        guild_id, session_id, member_id, status, role_id,
        role_name_snapshot, salary_snapshot, original_import_name, created_by
      ) values (
        target_guild_id, session_id, target_member_id, attendance_status_value, target_role_id,
        role_name, salary, imported_name, auth.uid()
      );
      added_count := added_count + 1;
    end if;
  end loop;

  insert into public.audit_entries (
    guild_id, actor_id, action, entity_type, entity_id, after_data
  ) values (
    target_guild_id, auth.uid(),
    case when existed_before then 'attendance.updated' else 'attendance.imported' end,
    'war_session', session_id,
    jsonb_build_object(
      'war_type', input_war_type,
      'war_result', war_result,
      'starts_at', session_starts_at,
      'ends_at', session_ends_at,
      'added_count', added_count,
      'updated_count', updated_count,
      'skipped_count', skipped_count,
      'input_count', jsonb_array_length(entries)
    )
  );

  return jsonb_build_object(
    'session_id', session_id,
    'existing_session', existed_before,
    'added_count', added_count,
    'updated_count', updated_count,
    'skipped_count', skipped_count
  );
end;
$$;

revoke all on function public.import_war_attendance(uuid, war_type, timestamptz, timestamptz, text, jsonb) from public;
grant execute on function public.import_war_attendance(uuid, war_type, timestamptz, timestamptz, text, jsonb) to authenticated;

NOTIFY pgrst, 'reload schema';
