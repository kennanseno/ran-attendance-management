import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { ACTIVE_GUILD_COOKIE } from "@/lib/guild-context";

const UUID_PATTERN = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }

  const guildId = typeof body === "object" && body !== null && "guildId" in body
    ? body.guildId
    : null;
  if (typeof guildId !== "string" || !UUID_PATTERN.test(guildId)) {
    return Response.json({ error: "Choose a valid guild." }, { status: 400 });
  }

  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError) return Response.json({ error: "Unable to verify your sign-in." }, { status: 401 });
  if (!user) return Response.json({ error: "Sign in before switching guilds." }, { status: 401 });

  const { data: membership, error: membershipError } = await supabase
    .from("guild_members")
    .select("guild_id")
    .eq("guild_id", guildId)
    .eq("profile_id", user.id)
    .maybeSingle();

  if (membershipError) {
    return Response.json({ error: "Unable to verify guild access." }, { status: 500 });
  }
  if (!membership) return Response.json({ error: "You are not a member of that guild." }, { status: 403 });

  const cookieStore = await cookies();
  cookieStore.set(ACTIVE_GUILD_COOKIE, membership.guild_id, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });

  return Response.json({ success: true });
}
