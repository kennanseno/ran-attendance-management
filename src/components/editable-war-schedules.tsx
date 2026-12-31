"use client";

import { useState } from "react";
import { Plus, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useAppNotifications } from "@/components/app-notifications";

const days = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

type Schedule = {
  id: string;
  war_type: "CW" | "TW";
  day_of_week: number;
  start_time: string;
  end_time: string;
  enabled: boolean;
};

export function EditableWarSchedules({ guildId, initialSchedules }: { guildId: string; initialSchedules: Schedule[] }) {
  const { notify } = useAppNotifications();
  const [schedules, setSchedules] = useState(initialSchedules);
  const [draft, setDraft] = useState<Schedule | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);

  async function saveSchedule(schedule: Schedule) {
    if (schedule.end_time <= schedule.start_time) {
      setSavingId(null);
      notify("End time must be after start time.", "error");
      return;
    }

    setSavingId(schedule.id);
    const supabase = createClient();
    const { error } = await supabase.from("war_schedules").update({
      war_type: schedule.war_type,
      day_of_week: schedule.day_of_week,
      start_time: schedule.start_time,
      end_time: schedule.end_time,
      enabled: schedule.enabled,
    }).eq("id", schedule.id).eq("guild_id", guildId);

    setSavingId(null);
    if (error) {
      notify(error.message, "error");
      return;
    }
    notify("War schedule saved.");
  }

  async function deleteSchedule(scheduleId: string) {
    if (!window.confirm("Delete this war schedule?")) return;
    const supabase = createClient();
    const { error } = await supabase.from("war_schedules").delete().eq("id", scheduleId).eq("guild_id", guildId);
    if (error) {
      notify(error.message, "error");
      return;
    }
    setSchedules((current) => current.filter((schedule) => schedule.id !== scheduleId));
    notify("War schedule deleted.");
  }

  function patchAndSaveSchedule(scheduleId: string, patch: Partial<Schedule>) {
    const current = schedules.find((schedule) => schedule.id === scheduleId);
    if (!current) return;

    const next = { ...current, ...patch };
    setSchedules((items) => items.map((schedule) => schedule.id === scheduleId ? next : schedule));
    void saveSchedule(next);
  }

  async function saveAllSchedules() {
    for (const schedule of schedules) {
      await saveSchedule(schedule);
      if (schedule.end_time <= schedule.start_time) return;
    }
  }

  async function addSchedule() {
    if (!draft) return;
    if (draft.end_time <= draft.start_time) {
      notify("End time must be after start time.", "error");
      return;
    }

    const supabase = createClient();
    const { data, error } = await supabase.from("war_schedules").insert({
      guild_id: guildId,
      war_type: draft.war_type,
      day_of_week: draft.day_of_week,
      start_time: draft.start_time,
      end_time: draft.end_time,
      enabled: draft.enabled,
    }).select("id, war_type, day_of_week, start_time, end_time, enabled").single();

    if (error) {
      notify(error.message, "error");
      return;
    }

    setSchedules((current) => [...current, data]);
    setDraft(null);
    notify("War schedule added.");
  }

  return (
    <div className="mt-5 space-y-3">
      <div className="flex min-h-11 items-center justify-between gap-3" aria-live="polite">
        <p className="text-sm text-[#91a1bc]">Changes save automatically or use Save changes.</p>
        <button type="button" onClick={saveAllSchedules} className="h-10 rounded-md border border-sky-400/25 px-4 text-sm text-sky-300">Save changes</button>
        {savingId && <p className="text-xs text-[#91a1bc]" role="status">Saving changes…</p>}
      </div>

      <div className="overflow-x-auto rounded-md border border-white/[0.09]">
        <table className="w-full min-w-[720px] border-collapse text-left text-sm">
          <thead className="bg-white/[0.025] text-[#91a1bc]">
            <tr>
              <th title="War type: CW (Club War) or TW (Territory War)." className="px-3 py-3 font-medium">Type</th>
              <th title="Weekday on which this recurring war takes place." className="px-3 py-3 font-medium">Day</th>
              <th title="Scheduled local start time." className="px-3 py-3 font-medium">Start</th>
              <th title="Scheduled local end time; must be later than the start." className="px-3 py-3 font-medium">End</th>
              <th title="Delete this recurring schedule." className="w-16 px-3 py-3 text-right font-medium">Action</th>
            </tr>
          </thead>
          <tbody>
            {schedules.map((schedule) => (
              <tr key={schedule.id} className="border-t border-white/[0.07]">
                <td className="p-2"><select aria-label="War type" title="Choose whether this recurring schedule is for Club War (CW) or Territory War (TW)." value={schedule.war_type} onChange={(event) => patchAndSaveSchedule(schedule.id, { war_type: event.target.value as "CW" | "TW" })} className="h-11 w-24 rounded-md border border-white/[0.11] bg-[#09142b] pl-3 pr-8"><option>CW</option><option>TW</option></select></td>
                <td className="p-2"><select aria-label="War day" title="The weekday on which this recurring war is scheduled." value={schedule.day_of_week} onChange={(event) => patchAndSaveSchedule(schedule.id, { day_of_week: Number(event.target.value) })} className="h-11 w-36 rounded-md border border-white/[0.11] bg-[#09142b] pl-3 pr-8">{days.map((day, index) => <option key={day} value={index}>{day}</option>)}</select></td>
                <td className="p-2"><input aria-label="War start time" title="Scheduled local start time for this war." type="time" value={schedule.start_time} onChange={(event) => patchAndSaveSchedule(schedule.id, { start_time: event.target.value })} className="h-11 w-32 rounded-md border border-white/[0.11] bg-[#09142b] px-3 text-white" /></td>
                <td className="p-2"><input aria-label="War end time" title="Scheduled local end time for this war; it must be later than the start." type="time" value={schedule.end_time} onChange={(event) => patchAndSaveSchedule(schedule.id, { end_time: event.target.value })} className="h-11 w-32 rounded-md border border-white/[0.11] bg-[#09142b] px-3 text-white" /></td>
                <td className="p-2"><div className="flex items-center justify-end gap-2"><button type="button" aria-label="Delete schedule" onClick={() => deleteSchedule(schedule.id)} className="grid size-9 place-items-center rounded-md border border-red-400/25 text-red-300"><X size={16} /></button></div></td>
              </tr>
            ))}

            {draft && (
              <tr className="border-t border-sky-400/20 bg-sky-400/[0.025]">
                <td className="p-2"><select aria-label="New schedule war type" title="Choose whether this recurring schedule is for Club War (CW) or Territory War (TW)." value={draft.war_type} onChange={(event) => setDraft({ ...draft, war_type: event.target.value as "CW" | "TW" })} className="h-11 w-24 rounded-md border border-sky-400/25 bg-[#09142b] pl-3 pr-8"><option>CW</option><option>TW</option></select></td>
                <td className="p-2"><select aria-label="New schedule war day" title="The weekday on which this recurring war is scheduled." value={draft.day_of_week} onChange={(event) => setDraft({ ...draft, day_of_week: Number(event.target.value) })} className="h-11 w-36 rounded-md border border-sky-400/25 bg-[#09142b] pl-3 pr-8">{days.map((day, index) => <option key={day} value={index}>{day}</option>)}</select></td>
                <td className="p-2"><input aria-label="New schedule start time" title="Scheduled local start time for this war." type="time" value={draft.start_time} onChange={(event) => setDraft({ ...draft, start_time: event.target.value })} className="h-11 w-32 rounded-md border border-sky-400/25 bg-[#09142b] px-3 text-white" /></td>
                <td className="p-2"><input aria-label="New schedule end time" title="Scheduled local end time for this war; it must be later than the start." type="time" value={draft.end_time} onChange={(event) => setDraft({ ...draft, end_time: event.target.value })} className="h-11 w-32 rounded-md border border-sky-400/25 bg-[#09142b] px-3 text-white" /></td>
                <td className="p-2"><div className="flex justify-end"><button type="button" aria-label="Cancel new schedule" onClick={() => setDraft(null)} className="grid size-9 place-items-center rounded-md border border-white/[0.12] text-[#91a1bc]"><X size={16} /></button></div></td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {!draft ? <button type="button" onClick={() => setDraft({ id: "", war_type: "CW", day_of_week: 2, start_time: "19:00", end_time: "21:00", enabled: true })} className="flex h-11 items-center gap-2 rounded-md border border-sky-400/25 px-4 text-sm text-sky-300"><Plus size={16} />Add schedule</button> : <button type="button" onClick={addSchedule} className="flex h-11 items-center gap-2 rounded-md border border-emerald-400/25 px-4 text-sm text-emerald-300"><Plus size={16} />Add schedule</button>}
    </div>
  );
}
