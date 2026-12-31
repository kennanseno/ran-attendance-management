"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { useAppNotifications } from "@/components/app-notifications";
import { PaginationControls } from "@/components/pagination-controls";
import { addDaysToDate, formatWarCalendarDate, getDateInTimeZone, getDateTimeInTimeZone, getSundayOfWeek, zonedDateTimeToIso } from "@/lib/timezone";

const REVIEW_PAGE_SIZE = 10;

type Member = { id: string; display_name: string; guild_role_id: string | null };
type Role = { id: string; name: string };
type Salary = { guild_role_id: string; war_type: "CW" | "TW"; win_amount: number; lose_amount: number; effective_from: string; effective_to: string | null };
export type Schedule = { id: string; war_type: "CW" | "TW"; day_of_week: number; start_time: string; end_time: string };
export type HistorySession = { id: string; war_type: "CW" | "TW"; war_result: "win" | "lose" | null; status: string; starts_at: string; ends_at: string; attendance_records: Array<{ member_id: string; status: string; salary_snapshot: number; role_name_snapshot: string | null }> };
export type AttendanceImportFormProps = { guildId: string; timezone: string; schedules: Schedule[]; sessions: HistorySession[]; refreshVersion: number };
type Entry = { name: string; memberId?: string; roleId?: string; status: "present" | "late" | "absent" | "excused"; resolved?: boolean };

function normalize(value: string) {
  return value.trim().replace(/\s+/g, " ").toLowerCase();
}

function editDistance(a: string, b: string) {
  const rows = Array.from({ length: a.length + 1 }, (_, index) => [index]);
  for (let index = 1; index <= b.length; index++) rows[0][index] = index;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      rows[i][j] = Math.min(rows[i - 1][j] + 1, rows[i][j - 1] + 1, rows[i - 1][j] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
  }
  return rows[a.length][b.length];
}

export function AttendanceImportForm({ guildId, timezone, schedules, sessions, refreshVersion }: AttendanceImportFormProps) {
  const { notify } = useAppNotifications();
  const [rawNames, setRawNames] = useState("");
  const [members, setMembers] = useState<Member[]>([]);
  const [roles, setRoles] = useState<Role[]>([]);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [warType, setWarType] = useState("CW");
  const [warResult, setWarResult] = useState("win");
  const [date, setDate] = useState("");
  const [startTime, setStartTime] = useState("19:00");
  const [endTime, setEndTime] = useState("21:00");
  const [salaries, setSalaries] = useState<Salary[]>([]);
  const [selectedScheduleId, setSelectedScheduleId] = useState("");
  const [reviewPage, setReviewPage] = useState(1);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const requestKey = `${guildId}:${refreshVersion}:${loadAttempt}`;
  const [loadState, setLoadState] = useState<{ requestKey: string; status: "loading" | "ready" | "error" }>({
    requestKey,
    status: "loading",
  });
  const isDataReady = loadState.requestKey === requestKey && loadState.status === "ready";

  useEffect(() => {
    let active = true;
    async function loadSupportingData() {
      try {
        const supabase = createClient();
        const [memberResult, roleResult] = await Promise.all([
          supabase.from("members").select("id, display_name, guild_role_id").eq("guild_id", guildId).eq("status", "active"),
          supabase.from("guild_roles").select("id, name").eq("guild_id", guildId).is("deleted_at", null),
        ]);
        if (memberResult.error) throw new Error(`Unable to load attendance members: ${memberResult.error.message}`);
        if (roleResult.error) throw new Error(`Unable to load guild roles: ${roleResult.error.message}`);

        const roleIds = (roleResult.data ?? []).map((role) => role.id);
        const salaryResult = roleIds.length
          ? await supabase.from("role_salaries")
              .select("guild_role_id, war_type, win_amount, lose_amount, effective_from, effective_to")
              .in("guild_role_id", roleIds)
          : { data: [], error: null };
        if (salaryResult.error) throw new Error(`Unable to load role salaries: ${salaryResult.error.message}`);
        if (!active) return;

        setMembers(memberResult.data ?? []);
        setRoles(roleResult.data ?? []);
        setSalaries((salaryResult.data ?? []) as Salary[]);
        setLoadState({ requestKey, status: "ready" });
      } catch (error) {
        if (!active) return;
        setLoadState({
          requestKey,
          status: "error",
        });
        notify(error instanceof Error ? error.message : "Unable to load the supporting attendance data.", "error");
      }
    }

    void loadSupportingData();
    return () => {
      active = false;
    };
  }, [guildId, refreshVersion, loadAttempt, requestKey, notify]);

  function prepare() {
    if (!isDataReady) return;
    const names = rawNames
      .split(/[,\n\r]+/)
      .map(normalize)
      .filter(Boolean);
    const unique = new Map<string, Entry>();
    names.forEach((name) => {
      if (unique.has(name)) return;
      const exact = members.find((member) => normalize(member.display_name) === name);
      unique.set(name, exact
        ? { name: exact.display_name, memberId: exact.id, roleId: exact.guild_role_id ?? undefined, status: "present", resolved: Boolean(exact.guild_role_id) }
        : { name, status: "present", resolved: false });
    });
    setEntries(Array.from(unique.values()));
    setReviewPage(1);
  }

  function updateEntry(index: number, patch: Partial<Entry>) {
    setEntries((current) => current.map((entry, entryIndex) => entryIndex === index ? { ...entry, ...patch } : entry));
  }

  async function confirm() {
    if (!isDataReady) {
      notify("Attendance lookup data has not finished loading.", "error");
      return;
    }
    if (!selectedScheduleId) {
      notify("Choose a schedule for this war session.", "error");
      return;
    }
    if (!date) {
      notify("Select the war date.", "error");
      return;
    }
    if (entries.length === 0) {
      notify("Enter and review at least one player name before confirming.", "error");
      return;
    }
    if (entries.some((entry) => !entry.resolved || !entry.roleId)) {
      notify("Assign a role to every new member.", "error");
      return;
    }

    let startsAt: string;
    let endsAt: string;
    try {
      startsAt = zonedDateTimeToIso(date, startTime, timezone);
      endsAt = zonedDateTimeToIso(date, endTime, timezone);
    } catch (error) {
      notify(error instanceof Error ? error.message : "Could not convert the war time using the guild timezone.", "error");
      return;
    }

    if (new Date(endsAt) <= new Date(startsAt)) {
      notify("End time must be after start time.", "error");
      return;
    }

    let result: unknown;
    try {
      const supabase = createClient();
      const absentEntries = absentMembers.map((member) => ({
        name: member.display_name,
        member_id: member.id,
        role_id: member.guild_role_id,
        status: "absent",
      }));
      const response = await supabase.rpc("import_war_attendance", {
        target_guild_id: guildId,
        input_war_type: warType,
        session_starts_at: startsAt,
        session_ends_at: endsAt,
        war_result: warResult,
        entries: [
          ...entries.map((entry) => ({
            name: entry.name,
            member_id: entry.memberId,
            role_id: entry.roleId,
            status: entry.status,
          })),
          ...absentEntries,
        ],
      });
      if (response.error) throw new Error(response.error.message);
      result = response.data;
    } catch (error) {
      notify(error instanceof Error ? error.message : "Unable to record attendance.", "error");
      return;
    }

    const summary = result as { existing_session?: boolean; added_count?: number; updated_count?: number; skipped_count?: number } | null;
    const addedCount = summary?.added_count ?? entries.length;
    const updatedCount = summary?.updated_count ?? 0;
    const skippedCount = summary?.skipped_count ?? 0;
    notify(
      `${summary?.existing_session ? "Attendance session updated" : "Attendance session recorded"}: ${addedCount} new, ${updatedCount} changed, ${skippedCount} unchanged.`,
    );
    window.dispatchEvent(new CustomEvent("attendance-session-saved", { detail: {
      existing_session: Boolean(summary?.existing_session),
      added_count: addedCount,
      updated_count: updatedCount,
      skipped_count: skippedCount,
    } }));
  }

  function getScheduleOccurrences() {
    const now = new Date();
    const currentSunday = getSundayOfWeek(getDateInTimeZone(now, timezone));

    const occurrences: Array<{ id: string; label: string; schedule: Schedule; date: string }> = [];
    for (const weekOffset of [-1, 0]) {
      for (const schedule of schedules) {
        const occurrenceDate = addDaysToDate(currentSunday, weekOffset * 7 + schedule.day_of_week);
        const occurrenceStart = zonedDateTimeToIso(occurrenceDate, schedule.start_time, timezone);
        if (weekOffset === 0 && new Date(occurrenceStart) > now) continue;

        occurrences.push({
          id: `${weekOffset}-${schedule.id}-${occurrenceDate}`,
          label: `${weekOffset === 0 ? "This week" : "Last week"} · ${schedule.war_type} · ${["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][schedule.day_of_week]} · ${schedule.start_time.slice(0, 5)}`,
          schedule,
          date: occurrenceDate,
        });
      }
    }

    return occurrences.sort((a, b) => b.date.localeCompare(a.date));
  }

  const scheduleOccurrences = getScheduleOccurrences();
  const selectedSession = selectedScheduleId && date
    ? sessions.find((session) =>
        session.war_type === warType
        && getDateTimeInTimeZone(new Date(session.starts_at), timezone).date === date
        && getDateTimeInTimeZone(new Date(session.starts_at), timezone).time === startTime
        && getDateTimeInTimeZone(new Date(session.ends_at), timezone).date === date
        && getDateTimeInTimeZone(new Date(session.ends_at), timezone).time === endTime)
    : undefined;

  function applySchedule(occurrenceId: string) {
    setSelectedScheduleId(occurrenceId);
    const occurrence = scheduleOccurrences.find((item) => item.id === occurrenceId);
    if (!occurrence) return;

    const schedule = occurrence.schedule;
    setWarType(schedule.war_type);
    setDate(occurrence.date);
    setStartTime(schedule.start_time.slice(0, 5));
    setEndTime(schedule.end_time.slice(0, 5));
  }

  function salaryForEntry(entry: Entry) {
    if (entry.status === "absent" || entry.status === "excused") return 0;
    const savedSalary = entry.memberId
      ? selectedSession?.attendance_records.find((record) => record.member_id === entry.memberId)?.salary_snapshot
      : undefined;
    if (savedSalary !== undefined) return Number(savedSalary);
    if (!entry.roleId) return 0;
    const roleMatch = roleSalariesForEntry(entry.roleId);
    return roleMatch;
  }

  function roleSalariesForEntry(roleId: string) {
    const salary = salaries
      .filter((item) => item.guild_role_id === roleId && item.war_type === warType)
      .filter((item) => item.effective_to === null)
      .sort((a, b) => new Date(b.effective_from).getTime() - new Date(a.effective_from).getTime())[0]
      ?? salaries
        .filter((item) => item.guild_role_id === roleId && item.war_type === warType)
        .sort((a, b) => new Date(b.effective_from).getTime() - new Date(a.effective_from).getTime())[0];
    if (!salary) return 0;
    return warResult === "win" ? Number(salary.win_amount) : Number(salary.lose_amount);
  }

  if (!isDataReady) {
    const loadError = loadState.requestKey === requestKey && loadState.status === "error";
    return (
      <section className="rounded-md border border-white/[0.09] bg-[#101d38]/90 p-5">
        <p className="text-sm font-semibold">{loadError ? "Attendance data could not be loaded" : "Loading attendance data..."}</p>
        {loadError
          ? <><p className="mt-2 text-sm text-[#91a1bc]">Check your connection, then retry loading the lookup data.</p><button type="button" onClick={() => { setLoadState({ requestKey, status: "loading" }); setLoadAttempt((attempt) => attempt + 1); }} className="mt-4 h-10 rounded-md border border-white/[0.12] px-4 text-sm">Retry</button></>
          : <p className="mt-2 text-sm text-[#91a1bc]" role="status">Member, role, and salary data is required before attendance can be reviewed or saved.</p>}
      </section>
    );
  }

  const unresolvedCount = entries.filter((entry) => !entry.resolved || !entry.roleId).length;
  const attendedMemberIds = new Set(entries.filter((entry) => entry.resolved && entry.memberId).map((entry) => entry.memberId as string));
  const attendedNames = new Set(entries.filter((entry) => entry.resolved).map((entry) => normalize(entry.name)));
  const existingSessionMemberIds = new Set(selectedSession?.attendance_records.map((record) => record.member_id) ?? []);
  const absentMembers = members.filter((member) =>
    !attendedMemberIds.has(member.id)
    && !attendedNames.has(normalize(member.display_name))
    && !existingSessionMemberIds.has(member.id));
  const payrollPreview = entries.reduce((total, entry) => total + salaryForEntry(entry), 0);
  const currentReviewPage = Math.min(reviewPage, Math.max(1, Math.ceil(entries.length / REVIEW_PAGE_SIZE)));
  const visibleEntries = entries
    .map((entry, index) => ({ entry, index }))
    .slice((currentReviewPage - 1) * REVIEW_PAGE_SIZE, currentReviewPage * REVIEW_PAGE_SIZE);

  return (
    <div className="space-y-4">
      <section className="rounded-md border border-white/[0.09] bg-[#101d38]/90 p-5">
        <h2 className="text-sm font-semibold">War details</h2>
        <div className="mt-4 grid gap-3 md:grid-cols-[minmax(260px,1fr)_160px]">
          <select aria-label="War schedule" title="Select a scheduled war occurrence to fill in the war type, date, and times." value={selectedScheduleId} onChange={(event) => applySchedule(event.target.value)} className="h-10 rounded-md border border-sky-400/25 bg-[#09142b] px-3 text-xs"><option value="">Choose current or last week</option>{scheduleOccurrences.map((occurrence) => <option key={occurrence.id} value={occurrence.id}>{occurrence.label} · {formatWarCalendarDate(occurrence.date)}</option>)}</select>
          <select aria-label="War result" title="Choose whether the guild won or lost; this determines which salary amount is used." value={warResult} onChange={(event) => setWarResult(event.target.value)} className="h-10 rounded-md border border-white/[0.11] bg-[#09142b] px-3 text-xs"><option value="win">Win</option><option value="lose">Lose</option></select>
        </div>
        {date && <p className="mt-3 text-xs text-[#91a1bc]">{warType} · {formatWarCalendarDate(date)} · {startTime}–{endTime}</p>}
      </section>

      <section className="rounded-md border border-white/[0.09] bg-[#101d38]/90 p-5">
        <label title="Enter the attending player names. Separate names with commas or put each name on its own line." className="block"><span className="mb-2 block text-xs font-medium text-[#b9c6da]">Player names — comma-separated or one per line</span><textarea title="Enter the attending player names. Separate names with commas or put each name on its own line." value={rawNames} onChange={(event) => setRawNames(event.target.value)} rows={4} placeholder="Ken, Nova, Blaze&#10;or one name per line" className="w-full rounded-md border border-white/[0.11] bg-[#09142b] p-3 text-xs outline-none placeholder:text-[#687995] focus:border-sky-400/60" /></label>
        <button type="button" onClick={prepare} className="mt-3 h-10 rounded-md bg-[#dcecff] px-4 text-xs font-semibold text-[#101d38]">Review names</button>
      </section>

      {entries.length > 0 && <section className="rounded-md border border-white/[0.09] bg-[#101d38]/90 p-5">
        <div className="mb-4 flex items-center justify-between"><h2 className="text-sm font-semibold">Review summary</h2><span className="text-xs text-[#91a1bc]">{entries.length} names · {unresolvedCount} unresolved</span></div>
        <div className="space-y-2">
          {visibleEntries.map(({ entry, index }) => {
            const exact = entry.memberId ? members.find((member) => member.id === entry.memberId) : undefined;
            const suggestions = exact ? [] : members.filter((member) => editDistance(normalize(member.display_name), normalize(entry.name)) <= 2).slice(0, 3);
            return <div key={`${entry.name}-${index}`} className="grid gap-2 rounded border border-white/[0.07] bg-white/[0.025] p-3 md:grid-cols-[1fr_180px] md:items-center">
              <div><p className="text-xs font-medium">{entry.name}</p>{exact ? <p className="mt-1 text-[11px] text-emerald-300">Exact match · {roles.find((role) => role.id === entry.roleId)?.name ?? "No role"} · {salaryForEntry(entry).toLocaleString()} gold</p> : suggestions.length ? <p className="mt-1 text-[11px] text-amber-300">Possible member matches</p> : <p className="mt-1 text-[11px] text-sky-300">New member</p>}</div>
              {!exact && suggestions.length > 0 && <div className="flex flex-wrap gap-2">{suggestions.map((member) => <button key={member.id} type="button" onClick={() => updateEntry(index, { memberId: member.id, name: member.display_name, roleId: member.guild_role_id ?? undefined, resolved: Boolean(member.guild_role_id) })} className="h-9 rounded-md border border-amber-400/25 px-3 text-xs text-amber-300">Confirm {member.display_name}</button>)}</div>}
              {!entry.memberId && <select aria-label={`Role for ${entry.name}`} title="Choose this member's guild role; the role determines their salary amount." value={entry.roleId ?? ""} onChange={(event) => updateEntry(index, { roleId: event.target.value, resolved: Boolean(event.target.value) })} className="h-9 rounded border border-white/[0.11] bg-[#09142b] px-2 text-xs"><option value="">Assign role</option>{roles.map((role) => <option key={role.id} value={role.id}>{role.name}</option>)}</select>}
              {!entry.memberId && entry.roleId && <div className="mt-1 text-[11px] text-[#b9c6da]"><span>{roles.find((role) => role.id === entry.roleId)?.name ?? "Role"}</span><span className="ml-2 text-emerald-300">{salaryForEntry(entry).toLocaleString()} gold</span></div>}
            </div>;
          })}
        </div>
        <PaginationControls page={currentReviewPage} pageSize={REVIEW_PAGE_SIZE} totalItems={entries.length} onPageChange={setReviewPage} />
        <div className="mt-4 rounded-md border border-white/[0.07] p-3"><p title="Existing attendance keeps its saved Gold snapshot; new attendance uses the applicable role salary." className="text-xs text-[#91a1bc]">Estimated payroll</p><p className="mt-2 text-lg font-semibold text-emerald-300">{payrollPreview.toLocaleString()} gold</p>{selectedSession && <p className="mt-1 text-[11px] text-[#8190a9]">Existing attendance keeps its saved Gold; new records use the applicable role salary.</p>}</div>
        {absentMembers.length > 0 && <div className="mt-3 rounded-md border border-amber-400/20 bg-amber-400/[0.04] p-3"><p title="Active members not listed as attending. They will be saved with absent status." className="mb-2 text-xs font-medium text-amber-300">Absent roster preview</p><p className="text-xs leading-6 text-[#b9c6da]">{absentMembers.map((member) => member.display_name).join(", ")}</p></div>}
        {(!selectedScheduleId || unresolvedCount > 0 || entries.length === 0) && <p className="mt-4 text-xs text-amber-300">{!selectedScheduleId ? "Choose a current or last-week schedule." : entries.length === 0 ? "Enter and review player names." : `Resolve ${unresolvedCount} unresolved name${unresolvedCount === 1 ? "" : "s"}.`}</p>}
        <button type="button" onClick={confirm} disabled={unresolvedCount > 0 || !selectedScheduleId || entries.length === 0} className="mt-4 h-10 rounded-md bg-[#dcecff] px-4 text-xs font-semibold text-[#101d38] disabled:cursor-not-allowed disabled:opacity-50">Confirm and record</button>
      </section>}

    </div>
  );
}
