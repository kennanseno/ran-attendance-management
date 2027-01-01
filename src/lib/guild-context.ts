import { cookies } from "next/headers";
import type { createClient } from "@/lib/supabase/server";

export const ACTIVE_GUILD_COOKIE = "active_guild_id";

export type AvailableGuild = {
  id: string;
  name: string;
  timezone: string;
};

type ServerSupabaseClient = Awaited<ReturnType<typeof createClient>>;

export async function getGuildContext(supabase: ServerSupabaseClient) {
  const cookieStore = await cookies();
  const selectedGuildId = cookieStore.get(ACTIVE_GUILD_COOKIE)?.value;
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError) throw new Error(`Unable to verify current user: ${authError.message}`);
  if (!user) {
    return {
      membership: null,
      guilds: [],
      user: null,
    };
  }

  const { data, error } = await supabase
    .from("guild_members")
    .select("guild_id, role, joined_at, guild:guilds(id, name, timezone)")
    .eq("profile_id", user.id)
    .order("joined_at")
    .order("guild_id");

  if (error) throw new Error(`Unable to load guild memberships: ${error.message}`);

  const memberships = (data ?? []).flatMap((membership) => {
    const guild = Array.isArray(membership.guild) ? membership.guild[0] : membership.guild;
    return guild ? [{ ...membership, guild }] : [];
  });
  const membership = memberships.find((item) => item.guild_id === selectedGuildId) ?? memberships[0] ?? null;

  return {
    membership,
    guilds: memberships.map((item) => item.guild as AvailableGuild),
    user,
  };
}
