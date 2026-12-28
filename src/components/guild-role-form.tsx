"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

export function GuildRoleForm({ guildId }: { guildId: string }) {
  const [name, setName] = useState("");
  const [cwSalary, setCwSalary] = useState("");
  const [twSalary, setTwSalary] = useState("");
  const [status, setStatus] = useState("");

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setStatus("");

    if (!name.trim()) {
      setStatus("Role name is required.");
      return;
    }

    const supabase = createClient();
    const { data: role, error: roleError } = await supabase
      .from("guild_roles")
      .insert({ guild_id: guildId, name: name.trim() })
      .select("id")
      .single();

    if (roleError || !role) {
      setStatus(roleError?.message ?? "Could not create role.");
      return;
    }

    const salaries = [];
    if (cwSalary !== "") salaries.push({ guild_role_id: role.id, war_type: "CW", win_amount: Number(cwSalary), lose_amount: 0 });
    if (twSalary !== "") salaries.push({ guild_role_id: role.id, war_type: "TW", win_amount: Number(twSalary), lose_amount: 0 });

    if (salaries.length) {
      const { error } = await supabase.from("role_salaries").insert(salaries);
      if (error) {
        setStatus(error.message);
        return;
      }
    }

    setName("");
    setCwSalary("");
    setTwSalary("");
    setStatus("Role and salaries saved.");
  }

  return (
    <form onSubmit={save} className="mt-5 grid gap-3 sm:grid-cols-3">
      <label title="The role assigned to members and used to determine their salary." className="text-[10px] text-[#91a1bc]">Role name<input value={name} onChange={(event) => setName(event.target.value)} placeholder="e.g. MVP" title="The role assigned to members and used to determine their salary." className="mt-1 h-10 w-full rounded-md border border-white/[0.11] bg-[#09142b] px-3 text-xs text-white placeholder:text-[#687995]" /></label>
      <label title="Gold paid for this role's Club War attendance when the guild wins. Leave blank for no CW salary." className="text-[10px] text-[#91a1bc]">CW gold<input type="number" min="0" value={cwSalary} onChange={(event) => setCwSalary(event.target.value)} placeholder="Enter gold amount" title="Gold paid for this role's Club War attendance when the guild wins. Leave blank for no CW salary." className="mt-1 h-10 w-full rounded-md border border-white/[0.11] bg-[#09142b] px-3 text-xs text-white placeholder:text-[#687995]" /></label>
      <label title="Gold paid for this role's Territory War attendance when the guild wins. Leave blank for no TW salary." className="text-[10px] text-[#91a1bc]">TW gold<input type="number" min="0" value={twSalary} onChange={(event) => setTwSalary(event.target.value)} placeholder="Enter gold amount" title="Gold paid for this role's Territory War attendance when the guild wins. Leave blank for no TW salary." className="mt-1 h-10 w-full rounded-md border border-white/[0.11] bg-[#09142b] px-3 text-xs text-white placeholder:text-[#687995]" /></label>
      {status && <p className="sm:col-span-3 text-xs text-sky-300" role="status">{status}</p>}
      <button type="submit" className="h-10 rounded-md bg-[#dcecff] text-xs font-semibold text-[#101d38] sm:col-span-3">Add role</button>
    </form>
  );
}
