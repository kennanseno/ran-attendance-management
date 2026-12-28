create or replace function public.log_guild_admin_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  old_data jsonb;
  new_data jsonb;
  change_data jsonb;
  target_guild_id uuid;
  target_entity_id uuid;
  target_entity_type text;
  target_actor_id uuid := auth.uid();
begin
  if target_actor_id is null then
    if tg_op = 'DELETE' then
      return old;
    end if;
    return new;
  end if;

  if tg_op in ('UPDATE', 'DELETE') then
    old_data := to_jsonb(old);
  end if;
  if tg_op in ('INSERT', 'UPDATE') then
    new_data := to_jsonb(new);
  end if;

  if tg_op = 'UPDATE' and old_data is not distinct from new_data then
    return new;
  end if;

  change_data := coalesce(new_data, old_data);
  target_entity_type := case tg_table_name
    when 'guilds' then 'guild'
    when 'guild_members' then 'guild_user'
    when 'guild_invitations' then 'invitation'
    when 'guild_roles' then 'guild_role'
    when 'role_salaries' then 'role_salary'
    when 'members' then 'member'
    when 'war_schedules' then 'war_schedule'
    when 'war_sessions' then 'war_session'
    when 'attendance_records' then 'attendance_record'
    when 'member_salary_payments' then 'salary_payment'
    else tg_table_name
  end;

  target_guild_id := coalesce(change_data ->> 'guild_id', change_data ->> 'id')::uuid;
  if tg_table_name = 'role_salaries' then
    select guild_id
    into target_guild_id
    from public.guild_roles
    where id = (change_data ->> 'guild_role_id')::uuid;
  end if;

  if target_guild_id is null then
    if tg_table_name = 'role_salaries' and tg_op = 'DELETE' then
      return old;
    end if;
    raise exception 'Unable to determine guild for audited % change', tg_table_name;
  end if;

  target_entity_id := case
    when tg_table_name = 'guilds' then (change_data ->> 'id')::uuid
    when tg_table_name = 'guild_members' then (change_data ->> 'profile_id')::uuid
    else nullif(change_data ->> 'id', '')::uuid
  end;

  if tg_table_name = 'guild_invitations' then
    old_data := old_data - 'token';
    new_data := new_data - 'token';
  end if;
  if tg_table_name = 'members' then
    old_data := old_data - 'discord_id';
    new_data := new_data - 'discord_id';
  end if;

  insert into public.audit_entries (
    guild_id,
    actor_id,
    action,
    entity_type,
    entity_id,
    before_data,
    after_data
  )
  values (
    target_guild_id,
    target_actor_id,
    lower(target_entity_type || '.' || case tg_op
      when 'INSERT' then 'created'
      when 'UPDATE' then 'updated'
      when 'DELETE' then 'deleted'
    end),
    target_entity_type,
    target_entity_id,
    old_data,
    new_data
  );

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

revoke all on function public.log_guild_admin_change() from public, anon, authenticated;

drop policy if exists audit_read on public.audit_entries;
drop policy if exists audit_entries_guild_read on public.audit_entries;
create policy audit_entries_guild_read
  on public.audit_entries
  for select
  using (public.is_guild_member(guild_id));

revoke insert, update, delete, truncate, references, trigger
  on public.audit_entries
  from anon, authenticated;
grant select on public.audit_entries to authenticated;

create index if not exists audit_entries_guild_created_idx
  on public.audit_entries (guild_id, created_at desc, id desc);

drop trigger if exists audit_guilds_changes on public.guilds;
create trigger audit_guilds_changes
  after insert or update or delete on public.guilds
  for each row execute function public.log_guild_admin_change();

drop trigger if exists audit_guild_members_changes on public.guild_members;
create trigger audit_guild_members_changes
  after insert or update or delete on public.guild_members
  for each row execute function public.log_guild_admin_change();

drop trigger if exists audit_guild_invitations_changes on public.guild_invitations;
create trigger audit_guild_invitations_changes
  after insert or update or delete on public.guild_invitations
  for each row execute function public.log_guild_admin_change();

drop trigger if exists audit_guild_roles_changes on public.guild_roles;
create trigger audit_guild_roles_changes
  after insert or update or delete on public.guild_roles
  for each row execute function public.log_guild_admin_change();

drop trigger if exists audit_role_salaries_changes on public.role_salaries;
create trigger audit_role_salaries_changes
  after insert or update or delete on public.role_salaries
  for each row execute function public.log_guild_admin_change();

drop trigger if exists audit_members_changes on public.members;
create trigger audit_members_changes
  after insert or update or delete on public.members
  for each row execute function public.log_guild_admin_change();

drop trigger if exists audit_war_schedules_changes on public.war_schedules;
create trigger audit_war_schedules_changes
  after insert or update or delete on public.war_schedules
  for each row execute function public.log_guild_admin_change();

drop trigger if exists audit_war_sessions_changes on public.war_sessions;
create trigger audit_war_sessions_changes
  after insert or update or delete on public.war_sessions
  for each row execute function public.log_guild_admin_change();

drop trigger if exists audit_attendance_records_changes on public.attendance_records;
create trigger audit_attendance_records_changes
  after insert or update or delete on public.attendance_records
  for each row execute function public.log_guild_admin_change();

drop trigger if exists audit_member_salary_payments_changes on public.member_salary_payments;
create trigger audit_member_salary_payments_changes
  after insert or update or delete on public.member_salary_payments
  for each row execute function public.log_guild_admin_change();
