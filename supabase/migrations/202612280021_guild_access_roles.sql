drop policy if exists guild_update on public.guilds;
create policy guild_update
  on public.guilds
  for update
  using (public.is_guild_admin(id))
  with check (public.is_guild_admin(id));

drop policy if exists guild_insert on public.guilds;
drop policy if exists guild_members_manage on public.guild_members;

drop policy if exists guild_invitations_manage on public.guild_invitations;
drop policy if exists guild_invitations_read on public.guild_invitations;
create policy guild_invitations_read
  on public.guild_invitations
  for select
  using (public.is_guild_admin(guild_id));

drop policy if exists profiles_guild_members_read on public.profiles;
drop policy if exists profiles_upsert on public.profiles;
create policy profiles_guild_members_read
  on public.profiles
  for select
  using (
    id = auth.uid()
    or exists (
      select 1
      from public.guild_members gm
      where gm.profile_id = profiles.id
        and public.is_guild_member(gm.guild_id)
    )
  );

drop policy if exists member_salary_payments_read on public.member_salary_payments;
create policy member_salary_payments_read
  on public.member_salary_payments
  for select
  using (public.is_guild_member(guild_id));

do $$
declare
  function_definition text;
  guarded_function_definition text;
begin
  function_definition := pg_get_functiondef('public.create_guild(text,text)'::regprocedure);
  if position('You already belong to a guild' in function_definition) = 0 then
    guarded_function_definition := replace(
      function_definition,
      'normalized_name := btrim(guild_name);',
      $guard$
      if auth.uid() is null then
        raise exception 'You must be signed in to create a guild';
      end if;

      if exists (select 1 from public.guild_members where profile_id = auth.uid()) then
        raise exception 'You already belong to a guild';
      end if;

      normalized_name := btrim(guild_name);
      $guard$
    );
    if guarded_function_definition = function_definition then
      raise exception 'Unable to add guild-creation access guard';
    end if;
    execute guarded_function_definition;
  end if;
end;
$$;

do $$
declare
  function_signature text;
  function_definition text;
begin
  foreach function_signature in array array[
    'public.get_member_salary_page(uuid,text,uuid,boolean,text,text,integer,integer)',
    'public.get_member_salary_payment_history_page(uuid,integer,integer)'
  ]
  loop
    function_definition := pg_get_functiondef(function_signature::regprocedure);
    if position('not public.is_guild_member(target_guild_id)' in function_definition) > 0 then
      continue;
    end if;
    if position('not public.is_guild_admin(target_guild_id)' in function_definition) = 0 then
      raise exception 'Expected admin-only check not found in %', function_signature;
    end if;
    execute replace(
      function_definition,
      'not public.is_guild_admin(target_guild_id)',
      'not public.is_guild_member(target_guild_id)'
    );
  end loop;
end;
$$;

revoke all on function public.get_member_salary_page(uuid, text, uuid, boolean, text, text, integer, integer) from public, anon;
grant execute on function public.get_member_salary_page(uuid, text, uuid, boolean, text, text, integer, integer) to authenticated;

revoke all on function public.get_member_salary_payment_history_page(uuid, integer, integer) from public, anon;
grant execute on function public.get_member_salary_payment_history_page(uuid, integer, integer) to authenticated;

create or replace function public.create_guild_invitation(
  target_guild_id uuid,
  invited_role public.guild_role
)
returns table (invitation_id uuid, invitation_token text, invitation_expires_at timestamptz, invitation_role public.guild_role)
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null or not public.is_guild_admin(target_guild_id) then
    raise exception 'Only guild admins can invite guild members';
  end if;

  if invited_role not in ('admin', 'read_only') then
    raise exception 'Invitations can only grant admin or read-only access';
  end if;

  return query
  insert into public.guild_invitations (guild_id, role, created_by)
  values (target_guild_id, invited_role, auth.uid())
  returning
    guild_invitations.id,
    guild_invitations.token,
    guild_invitations.expires_at,
    guild_invitations.role;
end;
$$;

revoke all on function public.create_guild_invitation(uuid, public.guild_role) from public, anon;
grant execute on function public.create_guild_invitation(uuid, public.guild_role) to authenticated;

create or replace function public.cancel_guild_invitation(
  target_invitation_id uuid
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  target_guild_id uuid;
begin
  if auth.uid() is null then
    raise exception 'You must be signed in to cancel an invitation';
  end if;

  select guild_id
  into target_guild_id
  from public.guild_invitations
  where id = target_invitation_id
    and status = 'pending'
  for update;

  if target_guild_id is null then
    raise exception 'Pending invitation not found';
  end if;

  if not public.is_guild_admin(target_guild_id) then
    raise exception 'Only guild admins can cancel invitations';
  end if;

  update public.guild_invitations
  set status = 'cancelled'
  where id = target_invitation_id;
end;
$$;

revoke all on function public.cancel_guild_invitation(uuid) from public, anon;
grant execute on function public.cancel_guild_invitation(uuid) to authenticated;

create or replace function public.accept_guild_invitation(invitation_token text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  target_invitation public.guild_invitations%rowtype;
  target_discord_id text;
begin
  if auth.uid() is null then
    raise exception 'Sign in before accepting a guild invitation';
  end if;

  select *
  into target_invitation
  from public.guild_invitations
  where token = invitation_token
  for update;

  if not found or target_invitation.status <> 'pending' then
    raise exception 'This invitation is no longer available';
  end if;

  if target_invitation.expires_at <= now() then
    raise exception 'This invitation has expired';
  end if;

  select discord_id
  into target_discord_id
  from public.profiles
  where id = auth.uid();

  if target_invitation.invited_discord_id is not null
    and target_invitation.invited_discord_id is distinct from target_discord_id then
    raise exception 'This invitation was issued to a different Discord account';
  end if;

  if exists (
    select 1
    from public.guild_members
    where guild_id = target_invitation.guild_id
      and profile_id = auth.uid()
  ) then
    raise exception 'You are already a member of this guild';
  end if;

  insert into public.guild_members (guild_id, profile_id, role)
  values (target_invitation.guild_id, auth.uid(), target_invitation.role);

  update public.guild_invitations
  set status = 'accepted'
  where id = target_invitation.id;

  return target_invitation.guild_id;
end;
$$;

revoke all on function public.accept_guild_invitation(text) from public, anon;
grant execute on function public.accept_guild_invitation(text) to authenticated;
