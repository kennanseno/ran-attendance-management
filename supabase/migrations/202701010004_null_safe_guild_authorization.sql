create or replace function public.is_guild_admin(target_guild uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(guild_role_for(target_guild) in ('owner', 'admin'), false);
$$;

create or replace function public.demote_guild_admin(
  target_guild_id uuid,
  target_profile_id uuid
)
returns void
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  updated_count integer;
begin
  if auth.uid() is null
    or target_guild_id is null
    or public.guild_role_for(target_guild_id) is distinct from 'owner' then
    raise exception 'Only the guild owner can change an admin to read-only';
  end if;

  update public.guild_members
  set role = 'read_only'
  where guild_id = target_guild_id
    and profile_id = target_profile_id
    and role = 'admin';

  get diagnostics updated_count = row_count;
  if updated_count = 0 then
    raise exception 'The user is no longer an admin of this guild';
  end if;
end;
$$;

revoke all on function public.demote_guild_admin(uuid, uuid) from public;
grant execute on function public.demote_guild_admin(uuid, uuid) to authenticated;

notify pgrst, 'reload schema';
