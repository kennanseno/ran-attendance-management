"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { useAppNotifications } from "@/components/app-notifications";

export function GuildInvitationAcceptance({ token }: { token: string }) {
  const router = useRouter();
  const { notify } = useAppNotifications();
  const [accepting, setAccepting] = useState(false);

  async function acceptInvitation() {
    setAccepting(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.rpc("accept_guild_invitation", {
        invitation_token: token,
      });

      if (error) {
        notify(error.message, "error");
        setAccepting(false);
        return;
      }

      notify("Guild invitation accepted.");
      router.replace("/dashboard");
      router.refresh();
    } catch (error) {
      notify(error instanceof Error ? error.message : "Unable to accept this invitation.", "error");
      setAccepting(false);
    }
  }

  return (
    <div className="app-panel w-full max-w-md p-6">
      <p className="text-xs font-semibold uppercase tracking-wide text-sky-300">Guild invitation</p>
      <h1 className="mt-3 text-xl font-semibold">Join this guild?</h1>
      <p className="mt-2 text-sm leading-6 text-[#91a1bc]">Accepting this invitation adds your Discord account to the guild with the access level selected by its administrator.</p>
      <button type="button" onClick={acceptInvitation} disabled={accepting} className="mt-5 h-11 rounded-md bg-[#dcecff] px-5 text-sm font-semibold text-[#101d38] disabled:opacity-50">
        {accepting ? "Accepting…" : "Accept invitation"}
      </button>
    </div>
  );
}
