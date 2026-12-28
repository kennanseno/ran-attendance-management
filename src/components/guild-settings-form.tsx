"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

const timezones = ["Asia/Manila", "Asia/Singapore", "Asia/Hong_Kong", "Asia/Tokyo", "Asia/Seoul", "UTC"];

export function GuildSettingsForm({ guild }: { guild: { id: string; name: string; timezone: string } }) {
  const [name, setName] = useState(guild.name);
  const [timezone, setTimezone] = useState(guild.timezone);
  const [status, setStatus] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  async function saveGeneral(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsLoading(true);
    setStatus("");

    const supabase = createClient();
    const { error } = await supabase
      .from("guilds")
      .update({ name: name.trim(), timezone })
      .eq("id", guild.id);

    setStatus(error ? error.message : "Guild settings saved.");
    setIsLoading(false);
  }

  return (
    <form onSubmit={saveGeneral} className="space-y-5">
      <label className="block" title="The name displayed throughout the app for this guild.">
        <span className="mb-2 block text-xs font-medium text-[#b9c6da]">Guild name</span>
        <input value={name} onChange={(event) => setName(event.target.value)} maxLength={80} title="The name displayed throughout the app for this guild." className="h-11 w-full rounded-md border border-white/[0.11] bg-[#09142b] px-3 text-sm outline-none focus:border-sky-400/60" />
      </label>
      <label className="block" title="Controls the timezone used for war dates and times throughout the app.">
        <span className="mb-2 block text-xs font-medium text-[#b9c6da]">App timezone</span>
        <select value={timezone} onChange={(event) => setTimezone(event.target.value)} title="Controls the timezone used for war dates and times throughout the app." className="h-11 w-full rounded-md border border-white/[0.11] bg-[#09142b] px-3 text-sm outline-none focus:border-sky-400/60">
          {timezones.map((value) => <option key={value} value={value}>{value}</option>)}
        </select>
      </label>
      {status && <p className="text-xs text-sky-300" role="status">{status}</p>}
      <button type="submit" disabled={isLoading} className="h-10 rounded-md bg-[#dcecff] px-4 text-xs font-semibold text-[#101d38] disabled:opacity-70">{isLoading ? "Saving…" : "Save settings"}</button>
    </form>
  );
}
