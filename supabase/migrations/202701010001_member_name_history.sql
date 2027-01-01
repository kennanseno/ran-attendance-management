create or replace function public.update_member_details(
  target_guild_id uuid,
  target_member_id uuid,
  target_display_name text,
  target_role_id uuid,
  target_status text
)
returns void
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  current_member public.members%rowtype;
  cleaned_display_name text;
  normalized_display_name text;
begin
  if auth.uid() is null or target_guild_id is null or not public.is_guild_admin(target_guild_id) then
    raise exception 'Only guild admins can update member details';
  end if;

  cleaned_display_name := btrim(target_display_name);
  if cleaned_display_name is null
    or char_length(cleaned_display_name) < 1
    or char_length(cleaned_display_name) > 80 then
    raise exception 'Member name must be between 1 and 80 characters';
  end if;

  if target_status is null or target_status not in ('active', 'inactive') then
    raise exception 'Invalid member status';
  end if;

  if target_role_id is not null and not exists (
    select 1
    from public.guild_roles gr
    where gr.id = target_role_id
      and gr.guild_id = target_guild_id
      and gr.deleted_at is null
  ) then
    raise exception 'The selected role does not belong to this guild';
  end if;

  select *
  into current_member
  from public.members
  where id = target_member_id
    and guild_id = target_guild_id
    and status in ('active', 'inactive')
  for update;

  if not found then
    raise exception 'Member not found in this guild';
  end if;

  normalized_display_name := lower(regexp_replace(cleaned_display_name, '[[:space:]]+', ' ', 'g'));

  if exists (
    select 1
    from public.members m
    where m.guild_id = target_guild_id
      and m.id <> target_member_id
      and m.status <> 'merged'
      and m.normalized_name = normalized_display_name
  ) then
    raise exception 'A member with this name already exists';
  end if;

  if current_member.normalized_name <> normalized_display_name then
    insert into public.member_name_aliases (member_id, original_name, normalized_name)
    values (current_member.id, current_member.display_name, current_member.normalized_name)
    on conflict (member_id, normalized_name) do nothing;
  end if;

  update public.members
  set display_name = cleaned_display_name,
      normalized_name = normalized_display_name,
      guild_role_id = target_role_id,
      status = target_status::public.member_status,
      updated_at = now()
  where id = target_member_id
    and guild_id = target_guild_id;
end;
$$;

revoke all on function public.update_member_details(uuid, uuid, text, uuid, text) from public;
grant execute on function public.update_member_details(uuid, uuid, text, uuid, text) to authenticated;

notify pgrst, 'reload schema';
