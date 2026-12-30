"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

const timezones = [
  "Asia/Manila",
  "Asia/Singapore",
  "Asia/Hong_Kong",
  "Asia/Tokyo",
  "Asia/Seoul",
  "UTC",
];

export function CreateGuildForm() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [timezone, setTimezone] = useState("Asia/Manila");
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    if (name.trim().length < 2) {
      setError("Guild name must be at least 2 characters.");
      return;
    }

    setIsLoading(true);
    const supabase = createClient();
    const { error: rpcError } = await supabase.rpc("create_guild", {
      guild_name: name.trim(),
      guild_timezone: timezone,
    });

    if (rpcError) {
      setError(
        rpcError.message.includes("A guild with this name already exists")
          ? "A guild with this name already exists. Choose a different name."
          : rpcError.message,
      );
      setIsLoading(false);
      return;
    }

    router.push("/dashboard");
    router.refresh();
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      <label className="block" title="The name displayed throughout the app for this guild.">
        <span className="mb-2 block text-xs font-medium text-[#b9c6da]">Guild name</span>
        <input
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="Enter guild name"
          title="The name displayed throughout the app for this guild."
          maxLength={80}
          className="h-11 w-full rounded-md border border-white/[0.11] bg-[#09142b] px-3 text-sm text-white outline-none placeholder:text-[#687995] focus:border-sky-400/60"
        />
      </label>

      <label className="block" title="Used to interpret and display this guild's war dates and times.">
        <span className="mb-2 block text-xs font-medium text-[#b9c6da]">Guild timezone</span>
        <select
          value={timezone}
          onChange={(event) => setTimezone(event.target.value)}
          title="Used to interpret and display this guild's war dates and times."
          className="h-11 w-full rounded-md border border-white/[0.11] bg-[#09142b] pl-3 pr-8 text-sm text-white outline-none focus:border-sky-400/60"
        >
          {timezones.map((value) => <option key={value} value={value}>{value}</option>)}
        </select>
      </label>

      {error && <p role="alert" className="rounded border border-red-400/20 bg-red-400/[0.07] px-3 py-2 text-xs text-red-300">{error}</p>}

      <button
        type="submit"
        disabled={isLoading}
        className="h-11 w-full rounded-md bg-[#dcecff] text-sm font-semibold text-[#101d38] hover:bg-white disabled:cursor-wait disabled:opacity-70"
      >
        {isLoading ? "Creating guild…" : "Create guild"}
      </button>
    </form>
  );
}
