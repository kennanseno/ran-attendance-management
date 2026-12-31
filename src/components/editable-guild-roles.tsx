"use client";

import { useState } from "react";
import { Plus, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useAppNotifications } from "@/components/app-notifications";

type Salary = { war_type: "CW" | "TW"; win_amount: number; lose_amount: number };
type GuildRole = { id: string; name: string; salaries: Salary[] };

export function EditableGuildRoles({ guildId, initialRoles }: { guildId: string; initialRoles: GuildRole[] }) {
  const { notify } = useAppNotifications();
  const [roles, setRoles] = useState(initialRoles);
  const [draft, setDraft] = useState<GuildRole | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);

  function salaryFor(role: GuildRole, warType: "CW" | "TW", result: "win" | "lose") {
    const salary = role.salaries.find((item) => item.war_type === warType);
    return result === "win" ? salary?.win_amount ?? 0 : salary?.lose_amount ?? 0;
  }

  function patchRole(roleId: string, patch: Partial<GuildRole>) {
    setRoles((current) => current.map((role) => role.id === roleId ? { ...role, ...patch } : role));
  }

  function patchSalary(roleId: string, warType: "CW" | "TW", result: "win" | "lose", amount: number) {
    setRoles((current) => current.map((role) => role.id === roleId ? {
      ...role,
      salaries: role.salaries.some((salary) => salary.war_type === warType)
        ? role.salaries.map((salary) => salary.war_type === warType ? {
            ...salary,
            win_amount: result === "win" ? amount : salary.win_amount,
            lose_amount: result === "lose" ? amount : salary.lose_amount,
          } : salary)
        : [...role.salaries, { war_type: warType, win_amount: result === "win" ? amount : 0, lose_amount: result === "lose" ? amount : 0 }],
    } : role));
  }

  async function saveRole(role: GuildRole) {
    if (!role.name.trim()) {
      notify("Role name is required.", "error");
      return;
    }

    setSavingId(role.id);
    const supabase = createClient();
    const { error: roleError } = await supabase.from("guild_roles").update({ name: role.name.trim() }).eq("id", role.id).eq("guild_id", guildId);
    if (roleError) {
      setSavingId(null);
      notify(roleError.message, "error");
      return;
    }

    for (const salary of role.salaries) {
      const now = new Date().toISOString();
      const { error: closeError } = await supabase.from("role_salaries").update({ effective_to: now }).eq("guild_role_id", role.id).eq("war_type", salary.war_type).is("effective_to", null);
      if (closeError) {
        setSavingId(null);
        notify(closeError.message, "error");
        return;
      }

      const { error: insertError } = await supabase.from("role_salaries").insert({ guild_role_id: role.id, war_type: salary.war_type, win_amount: salary.win_amount, lose_amount: salary.lose_amount, effective_from: now });
      if (insertError) {
        setSavingId(null);
        notify(insertError.message, "error");
        return;
      }
    }

    setSavingId(null);
    notify("Role and gold amounts saved.");
  }

  async function saveAllRoles() {
    for (const role of roles) {
      await saveRole(role);
    }
  }

  async function deleteRole(role: GuildRole) {
    if (!window.confirm(`Delete the ${role.name} role? Historical attendance remains unchanged.`)) return;
    const supabase = createClient();
    const { error } = await supabase.from("guild_roles").update({ deleted_at: new Date().toISOString() }).eq("id", role.id).eq("guild_id", guildId);
    if (error) {
      notify(error.message, "error");
      return;
    }

    setRoles((current) => current.filter((item) => item.id !== role.id));
    notify("Role deleted. Historical attendance is preserved.");
  }

  async function addRole() {
    if (!draft?.name.trim()) {
      notify("Role name is required.", "error");
      return;
    }

    const supabase = createClient();
    const { data: role, error: roleError } = await supabase.from("guild_roles").insert({ guild_id: guildId, name: draft.name.trim() }).select("id").single();
    if (roleError || !role) {
      notify(roleError?.message ?? "Could not create role.", "error");
      return;
    }

    const salaries = draft.salaries.map((salary) => ({ guild_role_id: role.id, war_type: salary.war_type, win_amount: salary.win_amount, lose_amount: salary.lose_amount }));
    if (salaries.length) {
      const { error } = await supabase.from("role_salaries").insert(salaries);
      if (error) {
        notify(error.message, "error");
        return;
      }
    }

    setRoles((current) => [...current, { id: role.id, name: draft.name.trim(), salaries: draft.salaries }]);
    setDraft(null);
    notify("Role and gold amounts added.");
  }

  function patchDraftSalary(warType: "CW" | "TW", result: "win" | "lose", amount: number) {
    if (!draft) return;
    setDraft({
      ...draft,
      salaries: draft.salaries.some((salary) => salary.war_type === warType)
        ? draft.salaries.map((salary) => salary.war_type === warType ? {
            ...salary,
            win_amount: result === "win" ? amount : salary.win_amount,
            lose_amount: result === "lose" ? amount : salary.lose_amount,
          } : salary)
        : [...draft.salaries, { war_type: warType, win_amount: result === "win" ? amount : 0, lose_amount: result === "lose" ? amount : 0 }],
    });
  }

  return (
    <div className="mt-5 space-y-3">
      <div className="flex min-h-11 items-center justify-between gap-3" aria-live="polite">
        <p className="text-sm text-[#91a1bc]">Changes save automatically or use Save changes.</p>
        <button type="button" onClick={saveAllRoles} className="h-10 rounded-md border border-sky-400/25 px-4 text-sm text-sky-300">Save changes</button>
        {savingId && <p className="text-xs text-[#91a1bc]" role="status">Saving changes…</p>}
      </div>

      <div className="overflow-x-auto rounded-md border border-white/[0.09]">
        <table className="w-full min-w-[620px] border-collapse text-left text-sm">
          <thead className="bg-white/[0.025] text-[#91a1bc]">
            <tr><th title="The role assigned to guild members." className="px-3 py-3 font-medium">Role</th><th title="Gold paid for this role's attendance when the guild wins a Club War." className="px-3 py-3 font-medium">CW win</th><th title="Gold paid for this role's attendance when the guild loses a Club War." className="px-3 py-3 font-medium">CW lose</th><th title="Gold paid for this role's attendance when the guild wins a Territory War." className="px-3 py-3 font-medium">TW win</th><th title="Gold paid for this role's attendance when the guild loses a Territory War." className="px-3 py-3 font-medium">TW lose</th><th title="Remove this role. Historical attendance remains unchanged." className="w-16 px-3 py-3 text-right font-medium">Action</th></tr>
          </thead>
          <tbody>
            {roles.map((role) => (
              <tr key={role.id} className="border-t border-white/[0.07]">
                <td className="p-2"><input aria-label={`Role name for ${role.name}`} title="The role assigned to guild members." value={role.name} onChange={(event) => patchRole(role.id, { name: event.target.value })} onBlur={() => { const latest = roles.find((item) => item.id === role.id); if (latest) void saveRole(latest); }} className="h-11 w-full min-w-40 rounded-md border border-white/[0.11] bg-[#09142b] px-3" /></td>
                <td className="p-2"><input aria-label={`CW win Gold for ${role.name}`} title="Gold paid for this role's attendance when the guild wins a Club War." type="number" min="0" value={salaryFor(role, "CW", "win") || ""} onChange={(event) => patchSalary(role.id, "CW", "win", Number(event.target.value))} onBlur={() => { const latest = roles.find((item) => item.id === role.id); if (latest) void saveRole(latest); }} className="h-11 w-28 rounded-md border border-white/[0.11] bg-[#09142b] px-3" /></td>
                <td className="p-2"><input aria-label={`CW lose Gold for ${role.name}`} title="Gold paid for this role's attendance when the guild loses a Club War." type="number" min="0" value={salaryFor(role, "CW", "lose") || ""} onChange={(event) => patchSalary(role.id, "CW", "lose", Number(event.target.value))} onBlur={() => { const latest = roles.find((item) => item.id === role.id); if (latest) void saveRole(latest); }} className="h-11 w-28 rounded-md border border-white/[0.11] bg-[#09142b] px-3" /></td>
                <td className="p-2"><input aria-label={`TW win Gold for ${role.name}`} title="Gold paid for this role's attendance when the guild wins a Territory War." type="number" min="0" value={salaryFor(role, "TW", "win") || ""} onChange={(event) => patchSalary(role.id, "TW", "win", Number(event.target.value))} onBlur={() => { const latest = roles.find((item) => item.id === role.id); if (latest) void saveRole(latest); }} className="h-11 w-28 rounded-md border border-white/[0.11] bg-[#09142b] px-3" /></td>
                <td className="p-2"><input aria-label={`TW lose Gold for ${role.name}`} title="Gold paid for this role's attendance when the guild loses a Territory War." type="number" min="0" value={salaryFor(role, "TW", "lose") || ""} onChange={(event) => patchSalary(role.id, "TW", "lose", Number(event.target.value))} onBlur={() => { const latest = roles.find((item) => item.id === role.id); if (latest) void saveRole(latest); }} className="h-11 w-28 rounded-md border border-white/[0.11] bg-[#09142b] px-3" /></td>
                <td className="p-2"><div className="flex items-center justify-end gap-2"><button type="button" aria-label={`Delete ${role.name}`} onClick={() => deleteRole(role)} className="grid size-9 place-items-center rounded-md border border-red-400/25 text-red-300"><X size={16} /></button></div></td>
              </tr>
            ))}

            {draft && (
              <tr className="border-t border-sky-400/20 bg-sky-400/[0.025]">
                <td className="p-2"><input aria-label="New role name" title="The role assigned to guild members." value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} placeholder="Role name" className="h-11 w-full min-w-40 rounded-md border border-sky-400/25 bg-[#09142b] px-3" /></td>
                <td className="p-2"><input aria-label="New role CW win Gold" title="Gold paid for this role's attendance when the guild wins a Club War." type="number" min="0" value={draft.salaries.find((salary) => salary.war_type === "CW")?.win_amount ?? ""} onChange={(event) => patchDraftSalary("CW", "win", Number(event.target.value))} className="h-11 w-28 rounded-md border border-sky-400/25 bg-[#09142b] px-3" /></td>
                <td className="p-2"><input aria-label="New role CW lose Gold" title="Gold paid for this role's attendance when the guild loses a Club War." type="number" min="0" value={draft.salaries.find((salary) => salary.war_type === "CW")?.lose_amount ?? ""} onChange={(event) => patchDraftSalary("CW", "lose", Number(event.target.value))} className="h-11 w-28 rounded-md border border-sky-400/25 bg-[#09142b] px-3" /></td>
                <td className="p-2"><input aria-label="New role TW win Gold" title="Gold paid for this role's attendance when the guild wins a Territory War." type="number" min="0" value={draft.salaries.find((salary) => salary.war_type === "TW")?.win_amount ?? ""} onChange={(event) => patchDraftSalary("TW", "win", Number(event.target.value))} className="h-11 w-28 rounded-md border border-sky-400/25 bg-[#09142b] px-3" /></td>
                <td className="p-2"><input aria-label="New role TW lose Gold" title="Gold paid for this role's attendance when the guild loses a Territory War." type="number" min="0" value={draft.salaries.find((salary) => salary.war_type === "TW")?.lose_amount ?? ""} onChange={(event) => patchDraftSalary("TW", "lose", Number(event.target.value))} className="h-11 w-28 rounded-md border border-sky-400/25 bg-[#09142b] px-3" /></td>
                <td className="p-2"><div className="flex justify-end"><button type="button" aria-label="Cancel new role" onClick={() => setDraft(null)} className="grid size-9 place-items-center rounded-md border border-white/[0.12] text-[#91a1bc]"><X size={16} /></button></div></td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {!draft ? <button type="button" onClick={() => setDraft({ id: "", name: "", salaries: [] })} className="flex h-11 items-center gap-2 rounded-md border border-sky-400/25 px-4 text-sm text-sky-300"><Plus size={16} />Add role</button> : <button type="button" onClick={addRole} className="flex h-11 items-center gap-2 rounded-md border border-emerald-400/25 px-4 text-sm text-emerald-300"><Plus size={16} />Add role</button>}
    </div>
  );
}
