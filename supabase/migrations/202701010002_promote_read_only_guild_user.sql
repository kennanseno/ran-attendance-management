create or replace function public.promote_read_only_guild_user(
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
    or not public.is_guild_admin(target_guild_id) then
    raise exception 'Only guild admins can change user access';
  end if;

  update public.guild_members
  set role = 'admin'
  where guild_id = target_guild_id
    and profile_id = target_profile_id
    and role = 'read_only';

  get diagnostics updated_count = row_count;
  if updated_count = 0 then
    raise exception 'The user is no longer a read-only member of this guild';
  end if;
end;
$$;

revoke all on function public.promote_read_only_guild_user(uuid, uuid) from public;
grant execute on function public.promote_read_only_guild_user(uuid, uuid) to authenticated;

notify pgrst, 'reload schema';
