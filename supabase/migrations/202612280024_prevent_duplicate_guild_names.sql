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
  if auth.uid() is null then
    raise exception 'You must be signed in to create a guild';
  end if;

  if exists (
    select 1
    from public.guild_members
    where profile_id = auth.uid()
  ) then
    raise exception 'You already belong to a guild';
  end if;

  normalized_name := btrim(guild_name);
  if char_length(normalized_name) < 2 then
    raise exception 'Guild name must be at least 2 characters';
  end if;

  perform pg_advisory_xact_lock(hashtext(lower(normalized_name)));

  if exists (
    select 1
    from public.guilds
    where lower(btrim(name)) = lower(normalized_name)
  ) then
    raise exception 'A guild with this name already exists';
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

notify pgrst, 'reload schema';
