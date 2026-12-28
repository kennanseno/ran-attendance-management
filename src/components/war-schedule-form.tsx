"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

const days = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export function WarScheduleForm({ guildId }: { guildId: string }) {
  const [warType, setWarType] = useState("CW");
  const [day, setDay] = useState("2");
  const [startTime, setStartTime] = useState("19:00");
  const [endTime, setEndTime] = useState("21:00");
  const [status, setStatus] = useState("");

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setStatus("");
    if (endTime <= startTime) {
      setStatus("End time must be after start time.");
      return;
    }

    const supabase = createClient();
    const { error } = await supabase.from("war_schedules").insert({
      guild_id: guildId,
      war_type: warType,
      day_of_week: Number(day),
      start_time: startTime,
      end_time: endTime,
    });
    setStatus(error ? error.message : "War schedule added.");
  }

  return (
    <form onSubmit={save} className="mt-5 grid grid-cols-2 gap-3">
      <select aria-label="War type" title="Choose whether this recurring schedule is for Club War (CW) or Territory War (TW)." value={warType} onChange={(event) => setWarType(event.target.value)} className="h-10 rounded-md border border-white/[0.11] bg-[#09142b] px-3 text-xs"><option>CW</option><option>TW</option></select>
      <select aria-label="War day" title="The weekday on which this recurring war is scheduled." value={day} onChange={(event) => setDay(event.target.value)} className="h-10 rounded-md border border-white/[0.11] bg-[#09142b] px-3 text-xs">{days.map((label, index) => <option key={label} value={index}>{label}</option>)}</select>
      <label title="The scheduled local start time for this war." className="text-[10px] text-[#91a1bc]">Start<input type="time" value={startTime} onChange={(event) => setStartTime(event.target.value)} title="The scheduled local start time for this war." className="mt-1 h-10 w-full rounded-md border border-white/[0.11] bg-[#09142b] px-3 text-xs text-white" /></label>
      <label title="The scheduled local end time for this war. It must be later than the start time." className="text-[10px] text-[#91a1bc]">End<input type="time" value={endTime} onChange={(event) => setEndTime(event.target.value)} title="The scheduled local end time for this war. It must be later than the start time." className="mt-1 h-10 w-full rounded-md border border-white/[0.11] bg-[#09142b] px-3 text-xs text-white" /></label>
      {status && <p className="col-span-2 text-xs text-sky-300" role="status">{status}</p>}
      <button type="submit" className="col-span-2 h-10 rounded-md bg-[#dcecff] text-xs font-semibold text-[#101d38]">Add schedule</button>
    </form>
  );
}
