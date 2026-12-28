create or replace function restore_attendance_import(
  target_audit_id uuid,
  restore_reason text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  target_entry audit_entries%rowtype;
  target_session_id uuid;
begin
  select * into target_entry
  from audit_entries
  where id = target_audit_id;

  if target_entry.id is null then
    raise exception 'Audit entry not found';
  end if;

  if not is_guild_admin(target_entry.guild_id) then
    raise exception 'Only guild admins can restore changes';
  end if;

  if target_entry.action <> 'attendance.imported' then
    raise exception 'This change type cannot be restored yet';
  end if;

  if target_entry.reversed_at is not null then
    raise exception 'This change has already been restored';
  end if;

  if btrim(coalesce(restore_reason, '')) = '' then
    raise exception 'A restoration reason is required';
  end if;

  target_session_id := target_entry.entity_id;

  update war_sessions
  set status = 'cancelled', updated_at = now()
  where id = target_session_id
    and guild_id = target_entry.guild_id;

  update audit_entries
  set reversed_at = now(), reversed_by = auth.uid(), reason = restore_reason
  where id = target_audit_id;

  insert into audit_entries (
    guild_id, actor_id, action, entity_type, entity_id, before_data, after_data, reason
  ) values (
    target_entry.guild_id,
    auth.uid(),
    'attendance.import.restored',
    'war_session',
    target_session_id,
    target_entry.after_data,
    jsonb_build_object('status', 'cancelled'),
    restore_reason
  );

  return target_session_id;
end;
$$;

revoke all on function restore_attendance_import(uuid, text) from public;
grant execute on function restore_attendance_import(uuid, text) to authenticated;
