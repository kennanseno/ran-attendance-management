create or replace function handle_new_discord_profile()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, discord_id, display_name, avatar_url)
  values (
    new.id,
    new.raw_user_meta_data ->> 'provider_id',
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', new.email),
    new.raw_user_meta_data ->> 'avatar_url'
  )
  on conflict (id) do update set
    discord_id = excluded.discord_id,
    display_name = excluded.display_name,
    avatar_url = excluded.avatar_url,
    updated_at = now();

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert or update on auth.users
  for each row execute function handle_new_discord_profile();

create or replace function create_guild(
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

  if exists (select 1 from guilds where slug = generated_slug) then
    generated_slug := generated_slug || '-' || substr(gen_random_uuid()::text, 1, 8);
  end if;

  insert into guilds (name, slug, timezone, created_by)
  values (normalized_name, generated_slug, guild_timezone, auth.uid())
  returning id into new_guild_id;

  insert into guild_members (guild_id, profile_id, role)
  values (new_guild_id, auth.uid(), 'owner');

  insert into audit_entries (guild_id, actor_id, action, entity_type, entity_id, after_data)
  values (
    new_guild_id,
    auth.uid(),
    'guild.created',
    'guild',
    new_guild_id,
    jsonb_build_object('name', normalized_name, 'timezone', guild_timezone)
  );

  return new_guild_id;
end;
$$;

revoke all on function create_guild(text, text) from public;
grant execute on function create_guild(text, text) to authenticated;
