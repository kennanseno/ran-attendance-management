drop function if exists public.restore_attendance_import(uuid, text);

drop policy if exists audit_insert on public.audit_entries;

create or replace function public.create_guild(
  guild_name text,
  guild_timezone text default 'Asia/Manila'
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  new_guild_id uuid;
  normalized_name text;
  generated_slug text;
begin
  normalized_name := btrim(guild_name);
  if char_length(normalized_name) < 2 then
    raise exception 'Guild name must be at least 2 characters';
  end if;

  if guild_timezone is null or guild_timezone = '' then
    raise exception 'Timezone is required';
  end if;

  generated_slug := lower(regexp_replace(normalized_name, '[^a-zA-Z0-9]+', '-', 'g'));
  generated_slug := trim(both '-' from generated_slug);
  if generated_slug = '' then
    raise exception 'Guild name must include letters or numbers';
  end if;

  if exists (select 1 from public.guilds where slug = generated_slug) then
    generated_slug := generated_slug || '-' || substr(gen_random_uuid()::text, 1, 8);
  end if;

  insert into public.guilds (name, slug, timezone, created_by)
  values (normalized_name, generated_slug, guild_timezone, auth.uid())
  returning id into new_guild_id;

  insert into public.guild_members (guild_id, profile_id, role)
  values (new_guild_id, auth.uid(), 'owner');

  return new_guild_id;
end;
$$;

revoke all on function public.create_guild(text, text) from public;
grant execute on function public.create_guild(text, text) to authenticated;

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
  v_session_id uuid;
  v_entry jsonb;
  v_member_id uuid;
  v_role_id uuid;
  v_imported_name text;
  v_normalized_name text;
  v_role_name text;
  v_salary numeric;
  v_attendance_status attendance_status;
  v_added integer := 0;
  v_updated integer := 0;
  v_skipped integer := 0;
  v_existing_session boolean := false;
  v_existing_attendance attendance_records%rowtype;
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

  select ws.id into v_session_id
  from public.war_sessions ws
  where ws.guild_id = target_guild_id
    and ws.war_type = input_war_type
    and ws.starts_at = session_starts_at
    and ws.ends_at = session_ends_at
    and ws.status <> 'cancelled'
  limit 1;

  if v_session_id is not null then
    v_existing_session := true;
    update public.war_sessions ws
    set war_result = import_war_attendance.war_result,
        status = 'completed',
        updated_at = now()
    where ws.id = v_session_id;
  else
    insert into public.war_sessions (
      guild_id, war_type, status, starts_at, ends_at, war_result, created_by
    ) values (
      target_guild_id, input_war_type, 'completed', session_starts_at, session_ends_at,
      import_war_attendance.war_result, auth.uid()
    ) returning id into v_session_id;
  end if;

  for v_entry in select * from jsonb_array_elements(entries)
  loop
    v_imported_name := btrim(v_entry ->> 'name');
    if v_imported_name = '' then
      raise exception 'Attendance names cannot be empty';
    end if;

    v_normalized_name := lower(regexp_replace(v_imported_name, '\\s+', ' ', 'g'));
    v_member_id := nullif(v_entry ->> 'member_id', '')::uuid;
    v_role_id := nullif(v_entry ->> 'role_id', '')::uuid;

    if v_member_id is null then
      if v_role_id is null then
        raise exception 'New member % requires a role', v_imported_name;
      end if;

      select m.id into v_member_id
      from public.members m
      where m.guild_id = target_guild_id
        and m.normalized_name = v_normalized_name
        and m.status = 'active'
      limit 1;

      if v_member_id is null then
        insert into public.members (guild_id, display_name, normalized_name, guild_role_id, status)
        values (target_guild_id, v_imported_name, v_normalized_name, v_role_id, 'active')
        returning id into v_member_id;
      end if;

      insert into public.member_name_aliases (member_id, original_name, normalized_name)
      values (v_member_id, v_imported_name, v_normalized_name)
      on conflict do nothing;
    else
      if not exists (
        select 1 from public.members m
        where m.id = v_member_id and m.guild_id = target_guild_id and m.status = 'active'
      ) then
        raise exception 'Member does not belong to this guild';
      end if;

      select m.guild_role_id into v_role_id
      from public.members m where m.id = v_member_id;

      insert into public.member_name_aliases (member_id, original_name, normalized_name)
      values (v_member_id, v_imported_name, v_normalized_name)
      on conflict do nothing;
    end if;

    select gr.name into v_role_name
    from public.guild_roles gr
    where gr.id = v_role_id
      and gr.guild_id = target_guild_id
      and gr.deleted_at is null;

    select coalesce(
      (
        select case
          when import_war_attendance.war_result = 'win' then rs.win_amount
          else rs.lose_amount
        end
        from public.role_salaries rs
        where rs.guild_role_id = v_role_id
          and rs.war_type = input_war_type
          and rs.effective_from <= session_starts_at
          and (rs.effective_to is null or rs.effective_to >= session_starts_at)
        order by rs.effective_from desc
        limit 1
      ),
      (
        select case
          when import_war_attendance.war_result = 'win' then rs.win_amount
          else rs.lose_amount
        end
        from public.role_salaries rs
        where rs.guild_role_id = v_role_id
          and rs.war_type = input_war_type
          and rs.effective_to is null
        order by rs.effective_from desc
        limit 1
      ),
      0
    ) into v_salary;

    v_attendance_status := coalesce((v_entry ->> 'status')::attendance_status, 'present');

    select ar.* into v_existing_attendance
    from public.attendance_records ar
    where ar.session_id = v_session_id and ar.member_id = v_member_id;

    if v_existing_attendance.id is not null then
      if v_existing_attendance.status = v_attendance_status
        and v_existing_attendance.role_id = v_role_id
        and v_existing_attendance.salary_snapshot = v_salary
      then
        v_skipped := v_skipped + 1;
      else
        update public.attendance_records ar
        set status = v_attendance_status,
            role_id = v_role_id,
            role_name_snapshot = v_role_name,
            salary_snapshot = v_salary,
            original_import_name = v_imported_name,
            created_by = auth.uid()
        where ar.session_id = v_session_id and ar.member_id = v_member_id;
        v_updated := v_updated + 1;
      end if;
    else
      insert into public.attendance_records (
        guild_id, session_id, member_id, status, role_id,
        role_name_snapshot, salary_snapshot, original_import_name, created_by
      ) values (
        target_guild_id, v_session_id, v_member_id, v_attendance_status, v_role_id,
        v_role_name, v_salary, v_imported_name, auth.uid()
      );
      v_added := v_added + 1;
    end if;
  end loop;

  return jsonb_build_object(
    'session_id', v_session_id,
    'existing_session', v_existing_session,
    'added_count', v_added,
    'updated_count', v_updated,
    'skipped_count', v_skipped
  );
end;
$$;

revoke all on function public.import_war_attendance(uuid, war_type, timestamptz, timestamptz, text, jsonb) from public;
grant execute on function public.import_war_attendance(uuid, war_type, timestamptz, timestamptz, text, jsonb) to authenticated;
