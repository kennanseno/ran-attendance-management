insert into public.profiles (id, discord_id, display_name, avatar_url)
select
  u.id,
  u.raw_user_meta_data ->> 'provider_id',
  coalesce(u.raw_user_meta_data ->> 'full_name', u.raw_user_meta_data ->> 'name', u.email),
  u.raw_user_meta_data ->> 'avatar_url'
from auth.users u
on conflict (id) do update set
  discord_id = excluded.discord_id,
  display_name = excluded.display_name,
  avatar_url = excluded.avatar_url,
  updated_at = now();

NOTIFY pgrst, 'reload schema';
