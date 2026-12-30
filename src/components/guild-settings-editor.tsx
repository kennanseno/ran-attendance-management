"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { GuildShell, type GuildAccessRole } from "@/components/guild-shell";
import { PaginationControls } from "@/components/pagination-controls";
import type { AvailableGuild } from "@/lib/guild-context";

const PAGE_SIZE = 10;

export type EditableSchedule = {
  id: string;
  war_type: "CW" | "TW";
  day_of_week: number;
  start_time: string;
  end_time: string;
};

export type EditableRole = {
  id: string;
  name: string;
  salaries: Array<{ war_type: "CW" | "TW"; win_amount: number; lose_amount: number }>;
};

export function GuildSettingsEditor({ guild, guilds, schedules: initialSchedules, roles: initialRoles, accessRole, initialStatus }: {
  guild: { id: string; name: string; timezone: string };
  guilds: AvailableGuild[];
  schedules: EditableSchedule[];
  roles: EditableRole[];
  accessRole: GuildAccessRole;
  initialStatus: string;
}) {
  const router = useRouter();
  const [name, setName] = useState(guild.name);
  const [timezone, setTimezone] = useState(guild.timezone);
  const [schedules, setSchedules] = useState(initialSchedules);
  const [roles, setRoles] = useState(initialRoles);
  const [schedulePage, setSchedulePage] = useState(1);
  const [rolePage, setRolePage] = useState(1);
  const [deletedScheduleIds, setDeletedScheduleIds] = useState<string[]>([]);
  const [deletedRoleIds, setDeletedRoleIds] = useState<string[]>([]);
  const [status, setStatus] = useState(initialStatus);
  const [isSaving, setIsSaving] = useState(false);
  const canManage = accessRole !== "read_only";

  const [baseline, setBaseline] = useState(() => JSON.stringify({ name: guild.name, timezone: guild.timezone, schedules: initialSchedules, roles: initialRoles }));
  const current = JSON.stringify({ name, timezone, schedules, roles });
  const isDirty = canManage && (baseline !== current || deletedScheduleIds.length > 0 || deletedRoleIds.length > 0);
  const currentSchedulePage = Math.min(schedulePage, Math.max(1, Math.ceil(schedules.length / PAGE_SIZE)));
  const currentRolePage = Math.min(rolePage, Math.max(1, Math.ceil(roles.length / PAGE_SIZE)));

  useEffect(() => {
    function confirmLeave(event: BeforeUnloadEvent) {
      if (!isDirty) return;
      event.preventDefault();
      event.returnValue = "";
    }

    window.addEventListener("beforeunload", confirmLeave);
    return () => window.removeEventListener("beforeunload", confirmLeave);
  }, [isDirty]);

  function salaryFor(role: EditableRole, warType: "CW" | "TW", result: "win" | "lose") {
    const salary = role.salaries.find((item) => item.war_type === warType);
    return result === "win" ? salary?.win_amount ?? 0 : salary?.lose_amount ?? 0;
  }

  function patchSalary(roleIndex: number, warType: "CW" | "TW", result: "win" | "lose", amount: number) {
    setRoles((items) => items.map((role, index) => index === roleIndex ? {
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

  async function saveSettings() {
    if (!canManage) return;
    setIsSaving(true);
    setStatus("");
    const supabase = createClient();

    const { error: guildError } = await supabase.from("guilds").update({ name: name.trim(), timezone }).eq("id", guild.id);
    if (guildError) {
      setStatus(guildError.message);
      setIsSaving(false);
      return;
    }

    for (const scheduleId of deletedScheduleIds) {
      await supabase.from("war_schedules").delete().eq("id", scheduleId).eq("guild_id", guild.id);
    }

    for (const schedule of schedules) {
      if (schedule.end_time <= schedule.start_time) {
        setStatus("A war schedule has an end time before its start time.");
        setIsSaving(false);
        return;
      }

      if (schedule.id) {
        const { error } = await supabase.from("war_schedules").update({ war_type: schedule.war_type, day_of_week: schedule.day_of_week, start_time: schedule.start_time, end_time: schedule.end_time, enabled: true }).eq("id", schedule.id).eq("guild_id", guild.id);
        if (error) {
          setStatus(error.message);
          setIsSaving(false);
          return;
        }
      } else {
        const { error } = await supabase.from("war_schedules").insert({ guild_id: guild.id, war_type: schedule.war_type, day_of_week: schedule.day_of_week, start_time: schedule.start_time, end_time: schedule.end_time, enabled: true });
        if (error) {
          setStatus(error.message);
          setIsSaving(false);
          return;
        }
      }
    }

    for (const roleId of deletedRoleIds) {
      await supabase.from("guild_roles").update({ deleted_at: new Date().toISOString() }).eq("id", roleId).eq("guild_id", guild.id);
    }

    for (const role of roles) {
      if (!role.name.trim()) {
        setStatus("A role name is required.");
        setIsSaving(false);
        return;
      }

      let roleId = role.id;
      if (!roleId) {
        const { data, error } = await supabase.from("guild_roles").insert({ guild_id: guild.id, name: role.name.trim() }).select("id").single();
        if (error || !data) {
          setStatus(error?.message ?? "Could not add role.");
          setIsSaving(false);
          return;
        }
        roleId = data.id;
      } else {
        const { error } = await supabase.from("guild_roles").update({ name: role.name.trim() }).eq("id", roleId).eq("guild_id", guild.id);
        if (error) {
          setStatus(error.message);
          setIsSaving(false);
          return;
        }
      }

      for (const salary of role.salaries) {
        const now = new Date().toISOString();
        await supabase.from("role_salaries").update({ effective_to: now }).eq("guild_role_id", roleId).eq("war_type", salary.war_type).is("effective_to", null);
        const { error } = await supabase.from("role_salaries").insert({ guild_role_id: roleId, war_type: salary.war_type, win_amount: salary.win_amount, lose_amount: salary.lose_amount, effective_from: now });
        if (error) {
          setStatus(error.message);
          setIsSaving(false);
          return;
        }
      }
    }

    setDeletedScheduleIds([]);
    setDeletedRoleIds([]);
    setBaseline(JSON.stringify({ name: name.trim(), timezone, schedules, roles }));
    setIsSaving(false);
    router.replace(`/dashboard/settings?_refresh=${Date.now()}&_saved=1`, { scroll: false });
  }

  function addSchedule() {
    setSchedulePage(Math.ceil((schedules.length + 1) / PAGE_SIZE));
    setSchedules([...schedules, { id: "", war_type: "CW", day_of_week: 2, start_time: "19:00", end_time: "21:00" }]);
  }

  function addRole() {
    setRolePage(Math.ceil((roles.length + 1) / PAGE_SIZE));
    setRoles([...roles, { id: "", name: "", salaries: [{ war_type: "CW", win_amount: 0, lose_amount: 0 }, { war_type: "TW", win_amount: 0, lose_amount: 0 }] }]);
  }

  const timezones = ["Asia/Manila", "Asia/Singapore", "Asia/Hong_Kong", "Asia/Tokyo", "Asia/Seoul", "UTC"];
  const days = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

  if (!canManage) {
    return (
      <GuildShell guildName={guild.name} timezone={guild.timezone} guilds={guilds} activeGuildId={guild.id}>
        <main className="page-enter min-h-screen p-4 text-[#edf4ff] sm:p-6">
          <div className="mx-auto max-w-6xl">
            <header className="mb-5"><p className="text-lg font-semibold">Guild Settings</p><p className="mt-1 text-sm text-[#91a1bc]">View timezone, war schedules, roles, and salaries</p></header>
            <section className="space-y-4">
              <article className="app-panel p-5"><h2 className="text-base font-semibold">General</h2><p className="mt-3 text-sm text-[#91a1bc]">Guild name: <span className="text-[#edf4ff]">{guild.name}</span></p><p className="mt-2 text-sm text-[#91a1bc]">Timezone: <span className="text-[#edf4ff]">{guild.timezone}</span></p></article>
              <article className="app-panel p-5"><h2 className="text-base font-semibold">War Schedules</h2>{schedules.length ? <ul className="mt-3 space-y-2 text-sm text-[#b9c6da]">{schedules.map((schedule) => <li key={schedule.id}>{schedule.war_type} · {days[schedule.day_of_week]} · {schedule.start_time}–{schedule.end_time}</li>)}</ul> : <p className="mt-3 text-sm text-[#91a1bc]">No schedules configured.</p>}</article>
              <article className="app-panel p-5"><h2 className="text-base font-semibold">Roles and Salaries</h2>{roles.length ? <ul className="mt-3 space-y-4 text-sm">{roles.map((role) => <li key={role.id}><p className="font-medium">{role.name}</p><p className="mt-1 text-[#91a1bc]">{role.salaries.map((salary) => `${salary.war_type}: win ${salary.win_amount.toLocaleString()}, lose ${salary.lose_amount.toLocaleString()}`).join(" · ") || "No salary configured"}</p></li>)}</ul> : <p className="mt-3 text-sm text-[#91a1bc]">No roles configured.</p>}</article>
            </section>
          </div>
        </main>
      </GuildShell>
    );
  }

  return (
    <GuildShell guildName={name} timezone={timezone} dirty={isDirty} guilds={guilds} activeGuildId={guild.id}>
      <main className="page-enter min-h-screen p-4 pb-28 text-[#edf4ff] sm:p-6">
        <div className="mx-auto max-w-6xl">
          <header className="mb-5"><p className="text-lg font-semibold">Guild Settings</p><p className="mt-1 text-sm text-[#91a1bc]">Timezone, war schedules, roles, and salaries</p></header>

          {status && <p className="mb-4 rounded-md border border-sky-400/20 bg-sky-400/[0.06] px-4 py-3 text-sm text-sky-300" role="status">{status}</p>}

          <section className="space-y-4">
            <article className="app-panel p-5 sm:p-6"><h2 className="mb-5 text-base font-semibold">General</h2><div className="grid gap-4 md:grid-cols-2"><label title="The name displayed throughout the app for this guild." className="text-sm text-[#91a1bc]">Guild name<input title="The name displayed throughout the app for this guild." value={name} onChange={(event) => setName(event.target.value)} maxLength={80} className="mt-2 h-11 w-full rounded-md border border-white/[0.11] bg-[#09142b] px-3 text-sm text-white" /></label><label title="Controls the timezone used for war dates and times throughout the app." className="text-sm text-[#91a1bc]">App timezone<select title="Controls the timezone used for war dates and times throughout the app." value={timezone} onChange={(event) => setTimezone(event.target.value)} className="mt-2 h-11 w-full rounded-md border border-white/[0.11] bg-[#09142b] px-3 text-sm text-white">{timezones.map((value) => <option key={value} value={value}>{value}</option>)}</select></label></div></article>

            <article className="app-panel p-5 sm:p-6"><div className="flex items-center justify-between gap-3"><div><h2 className="text-base font-semibold">War Schedules</h2><p className="mt-1 text-sm text-[#91a1bc]">Recurring CW and TW times</p></div><button type="button" onClick={addSchedule} className="flex h-10 items-center gap-2 rounded-md border border-sky-400/25 px-3 text-sm text-sky-300"><Plus size={16} />Add schedule</button></div>
              <div className="mt-5 overflow-x-auto rounded-md border border-white/[0.09]"><table className="w-full min-w-[680px] border-collapse text-left text-sm"><thead className="bg-white/[0.025] text-[#91a1bc]"><tr><th title="War type: CW (Club War) or TW (Territory War)." className="px-3 py-3 font-medium">Type</th><th title="Weekday on which this recurring war takes place." className="px-3 py-3 font-medium">Day</th><th title="Scheduled local start time." className="px-3 py-3 font-medium">Start</th><th title="Scheduled local end time; must be later than the start." className="px-3 py-3 font-medium">End</th><th title="Remove this schedule from the saved settings." className="w-16 px-3 py-3 text-right font-medium">Action</th></tr></thead><tbody>{schedules.map((schedule, index) => ({ schedule, index })).slice((currentSchedulePage - 1) * PAGE_SIZE, currentSchedulePage * PAGE_SIZE).map(({ schedule, index }) => <tr key={schedule.id || `new-${index}`} className="border-t border-white/[0.07]"><td className="p-2"><select aria-label={`War type for schedule ${index + 1}`} title="Choose whether this recurring schedule is for Club War (CW) or Territory War (TW)." value={schedule.war_type} onChange={(event) => setSchedules((items) => items.map((item, itemIndex) => itemIndex === index ? { ...item, war_type: event.target.value as "CW" | "TW" } : item))} className="h-11 w-full min-w-24 rounded-md border border-white/[0.11] bg-[#09142b] pl-3 pr-8"><option>CW</option><option>TW</option></select></td><td className="p-2"><select aria-label={`War day for schedule ${index + 1}`} title="The weekday on which this recurring war is scheduled." value={schedule.day_of_week} onChange={(event) => setSchedules((items) => items.map((item, itemIndex) => itemIndex === index ? { ...item, day_of_week: Number(event.target.value) } : item))} className="h-11 w-full min-w-36 rounded-md border border-white/[0.11] bg-[#09142b] pl-3 pr-8">{days.map((day, dayIndex) => <option key={day} value={dayIndex}>{day}</option>)}</select></td><td className="p-2"><input aria-label={`Start time for schedule ${index + 1}`} title="Scheduled local start time for this war." type="time" value={schedule.start_time} onChange={(event) => setSchedules((items) => items.map((item, itemIndex) => itemIndex === index ? { ...item, start_time: event.target.value } : item))} className="h-11 w-32 rounded-md border border-white/[0.11] bg-[#09142b] px-3 text-white" /></td><td className="p-2"><input aria-label={`End time for schedule ${index + 1}`} title="Scheduled local end time for this war; it must be later than the start." type="time" value={schedule.end_time} onChange={(event) => setSchedules((items) => items.map((item, itemIndex) => itemIndex === index ? { ...item, end_time: event.target.value } : item))} className="h-11 w-32 rounded-md border border-white/[0.11] bg-[#09142b] px-3 text-white" /></td><td className="p-2"><div className="flex justify-end"><button type="button" aria-label="Delete schedule" title="Remove this schedule from the saved settings." onClick={() => { if (schedule.id) setDeletedScheduleIds((items) => [...items, schedule.id]); setSchedulePage((page) => Math.min(page, Math.max(1, Math.ceil((schedules.length - 1) / PAGE_SIZE)))); setSchedules((items) => items.filter((_, itemIndex) => itemIndex !== index)); }} className="grid size-9 place-items-center rounded-md border border-red-400/25 text-red-300"><X size={16} /></button></div></td></tr>)}</tbody></table></div>
              <PaginationControls page={currentSchedulePage} pageSize={PAGE_SIZE} totalItems={schedules.length} onPageChange={setSchedulePage} />
            </article>

            <article className="app-panel p-5 sm:p-6"><div className="flex items-center justify-between gap-3"><div><h2 className="text-base font-semibold">Roles and Salaries</h2><p className="mt-1 text-sm text-[#91a1bc]">CW and TW win/lose gold amounts</p></div><button type="button" onClick={addRole} className="flex h-10 items-center gap-2 rounded-md border border-sky-400/25 px-3 text-sm text-sky-300"><Plus size={16} />Add role</button></div>
              <div className="mt-5 overflow-x-auto rounded-md border border-white/[0.09]"><table className="w-full min-w-[760px] border-collapse text-left text-sm"><thead className="bg-white/[0.025] text-[#91a1bc]"><tr><th title="The role assigned to guild members." className="px-3 py-3 font-medium">Role</th><th title="Gold paid for this role's attendance when the guild wins a Club War." className="px-3 py-3 font-medium">CW win</th><th title="Gold paid for this role's attendance when the guild loses a Club War." className="px-3 py-3 font-medium">CW lose</th><th title="Gold paid for this role's attendance when the guild wins a Territory War." className="px-3 py-3 font-medium">TW win</th><th title="Gold paid for this role's attendance when the guild loses a Territory War." className="px-3 py-3 font-medium">TW lose</th><th title="Remove this role. Historical attendance remains unchanged." className="w-16 px-3 py-3 text-right font-medium">Action</th></tr></thead><tbody>{roles.map((role, index) => ({ role, index })).slice((currentRolePage - 1) * PAGE_SIZE, currentRolePage * PAGE_SIZE).map(({ role, index }) => <tr key={role.id || `new-${index}`} className="border-t border-white/[0.07]"><td className="p-2"><input aria-label={`Role name for role ${index + 1}`} title="The role assigned to guild members." value={role.name} onChange={(event) => setRoles((items) => items.map((item, itemIndex) => itemIndex === index ? { ...item, name: event.target.value } : item))} className="h-11 w-full min-w-40 rounded-md border border-white/[0.11] bg-[#09142b] px-3" /></td>{([['CW', 'win'], ['CW', 'lose'], ['TW', 'win'], ['TW', 'lose']] as const).map(([warType, result]) => <td key={`${warType}-${result}`} className="p-2"><input aria-label={`${warType} ${result} Gold for role ${index + 1}`} title={`Gold paid for this role's attendance when the guild ${result === "win" ? "wins" : "loses"} a ${warType === "CW" ? "Club War" : "Territory War"}.`} type="number" min="0" value={result === 'win' ? salaryFor(role, warType, 'win') : salaryFor(role, warType, 'lose')} onChange={(event) => patchSalary(index, warType, result, Number(event.target.value))} className="h-11 w-full min-w-28 rounded-md border border-white/[0.11] bg-[#09142b] px-3" /></td>) }<td className="p-2"><div className="flex justify-end"><button type="button" aria-label="Delete role" title="Remove this role. Historical attendance remains unchanged." onClick={() => { if (role.id) setDeletedRoleIds((items) => [...items, role.id]); setRolePage((page) => Math.min(page, Math.max(1, Math.ceil((roles.length - 1) / PAGE_SIZE)))); setRoles((items) => items.filter((_, itemIndex) => itemIndex !== index)); }} className="grid size-9 place-items-center rounded-md border border-red-400/25 text-red-300"><X size={16} /></button></div></td></tr>)}</tbody></table></div>
              <PaginationControls page={currentRolePage} pageSize={PAGE_SIZE} totalItems={roles.length} onPageChange={setRolePage} />
              <div className="mt-4 flex justify-end"><button type="button" disabled={!isDirty || isSaving} onClick={saveSettings} className="h-11 min-w-36 rounded-md bg-[#dcecff] px-5 text-sm font-semibold text-[#101d38] disabled:cursor-not-allowed disabled:opacity-50">{isSaving ? "Saving..." : "Save Settings"}</button></div>
            </article>
          </section>
        </div>

      </main>
    </GuildShell>
  );
}
