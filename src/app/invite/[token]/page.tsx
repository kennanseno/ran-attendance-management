import { connection } from "next/server";
import { isAuthSessionMissingError } from "@supabase/supabase-js";
import { DiscordSignIn } from "@/components/discord-sign-in";
import { GuildInvitationAcceptance } from "@/components/guild-invitation-acceptance";
import { createClient } from "@/lib/supabase/server";

export const instant = false;

export default async function InvitationPage({ params: paramsPromise }: {
  params: Promise<{ token: string }>;
}) {
  await connection();
  const { token } = await paramsPromise;
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();

  if (error && !isAuthSessionMissingError(error)) {
    throw new Error(`Unable to verify your sign-in: ${error.message}`);
  }

  return (
    <main className="grid min-h-screen place-items-center bg-[#071126] p-4 text-[#edf4ff]">
      {user
        ? <GuildInvitationAcceptance token={token} />
        : <div className="app-panel w-full max-w-md p-6">
          <p className="text-xs font-semibold uppercase tracking-wide text-sky-300">Guild invitation</p>
          <h1 className="mt-3 text-xl font-semibold">Sign in to continue</h1>
          <p className="mt-2 text-sm leading-6 text-[#91a1bc]">Sign in with the Discord account you want to add, then accept the invitation.</p>
          <div className="mt-5"><DiscordSignIn nextPath={`/invite/${encodeURIComponent(token)}`} /></div>
        </div>}
    </main>
  );
}
