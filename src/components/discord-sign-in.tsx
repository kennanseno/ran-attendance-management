"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

export function DiscordSignIn({ nextPath = "/dashboard" }: { nextPath?: string }) {
  const [isLoading, setIsLoading] = useState(false);
  const [message, setMessage] = useState("");

  async function signIn() {
    setIsLoading(true);
    setMessage("");

    let supabase;
    try {
      supabase = createClient();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Supabase is not configured.");
      setIsLoading(false);
      return;
    }
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "discord",
      options: {
        redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(nextPath)}`,
      },
    });

    if (error) {
      setIsLoading(false);
      setMessage(
        error.message.includes("Unsupported provider")
          ? "Discord OAuth is not enabled in Supabase yet. Enable the Discord provider in Authentication → Providers."
          : error.message,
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
      {message && <p role="alert" className="max-w-sm text-xs text-amber-300">{message}</p>}
    </div>
  );
}
