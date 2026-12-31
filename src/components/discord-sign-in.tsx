"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { useAppNotifications } from "@/components/app-notifications";

export function DiscordSignIn({ nextPath = "/dashboard" }: { nextPath?: string }) {
  const { notify } = useAppNotifications();
  const [isLoading, setIsLoading] = useState(false);

  async function signIn() {
    setIsLoading(true);

    let supabase;
    try {
      supabase = createClient();
    } catch (error) {
      notify(error instanceof Error ? error.message : "Supabase is not configured.", "error");
      setIsLoading(false);
      return;
    }
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "discord",
        options: {
          redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(nextPath)}`,
        },
      });

      if (error) {
        setIsLoading(false);
        notify(
          error.message.includes("Unsupported provider")
            ? "Discord OAuth is not enabled in Supabase yet. Enable the Discord provider in Authentication → Providers."
            : error.message,
          "error",
        );
      }
    } catch (error) {
      setIsLoading(false);
      notify(
        error instanceof Error ? error.message : "Unable to start Discord sign-in.",
        "error",
      );
    }
  }

  return (
    <div className="flex flex-col items-start gap-2">
      <button
        type="button"
        onClick={signIn}
        disabled={isLoading}
        className="inline-flex h-11 items-center justify-center rounded-md bg-[#dcecff] px-5 text-sm font-semibold text-[#101d38] hover:bg-white disabled:cursor-wait disabled:opacity-70"
      >
        {isLoading ? "Connecting…" : "Continue with Discord"}
      </button>
    </div>
  );
}
