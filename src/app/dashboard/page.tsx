import { redirect } from "next/navigation";
import { connection } from "next/server";
import { CalendarDays, CircleDollarSign, ShieldCheck, Swords, Users } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { GuildShell } from "@/components/guild-shell";
import { UpcomingWarList } from "@/components/upcoming-war-list";
import { SnapshotRefreshControl } from "@/components/snapshot-refresh-control";
import { addDaysToDate, formatDateInTimeZone, formatDateTimeInTimeZone, getDateTimeInTimeZone } from "@/lib/timezone";
import { getPageHref, getPageNumber } from "@/lib/pagination";
import type { PaginationSearchParams } from "@/lib/pagination";
import { getGuildContext } from "@/lib/guild-context";

export const instant = false;

const SCHEDULE_PAGE_SIZE = 10;

export default async function Dashboard({ searchParams: searchParamsPromise }: {
  searchParams: Promise<PaginationSearchParams>;
}) {
  await connection();
  const searchParams = await searchParamsPromise;
  const requestedSchedulePage = getPageNumber(searchParams.page);
  const supabase = await createClient();
  const { membership, guilds } = await getGuildContext(supabase);
  if (!membership) {
    redirect("/guilds/new");
  }

  const guild = membership.guild;

  const [{ count: memberCount }, { data: sessions }, { data: schedules, count: scheduleCount, error: scheduleError }, { data: attendance }, { data: payments }] = await Promise.all([
    supabase.from("members").select("id", { count: "exact", head: true }).eq("guild_id", guild.id).eq("status", "active"),
    supabase.from("war_sessions").select("id, war_type, status, starts_at").eq("guild_id", guild.id).order("starts_at", { ascending: false }),
    supabase.from("war_schedules").select("id, war_type, day_of_week, start_time, end_time", { count: "exact" }).eq("guild_id", guild.id).eq("enabled", true).order("day_of_week").order("start_time").range((requestedSchedulePage - 1) * SCHEDULE_PAGE_SIZE, requestedSchedulePage * SCHEDULE_PAGE_SIZE - 1),
    supabase.from("attendance_records").select("session_id, member_id, status, salary_snapshot").eq("guild_id", guild.id),
    supabase.from("member_salary_payments").select("member_id, amount").eq("guild_id", guild.id),
  ]);
  const dataAsOf = formatDateTimeInTimeZone(new Date(), guild.timezone);

  if (scheduleError) throw new Error(`Unable to load upcoming war schedules: ${scheduleError.message}`);
  const totalSchedules = scheduleCount ?? 0;
  const schedulePage = Math.min(requestedSchedulePage, Math.max(1, Math.ceil(totalSchedules / SCHEDULE_PAGE_SIZE)));
  if (schedulePage !== requestedSchedulePage) {
    redirect(getPageHref("/dashboard", searchParams, schedulePage));
  }

  const now = new Date();
  const { date: today, time: localTime } = getDateTimeInTimeZone(now, guild.timezone);
  const currentWeekday = new Date(`${today}T00:00:00Z`).getUTCDay();
  const upcomingSchedules = (schedules ?? []).map((schedule) => {
    const daysUntilSchedule = (schedule.day_of_week - currentWeekday + 7) % 7;
    const isTodayAfterStart = daysUntilSchedule === 0 && schedule.start_time.slice(0, 5) <= localTime;
    return {
      ...schedule,
      nextDate: addDaysToDate(today, daysUntilSchedule + (isTodayAfterStart ? 7 : 0)),
    };
  });

  const cwCount = sessions?.filter((session) => session.war_type === "CW").length ?? 0;
  const twCount = sessions?.filter((session) => session.war_type === "TW").length ?? 0;
  const earnedSalaryByMember = new Map<string, number>();
  for (const record of attendance ?? []) {
    if (record.status !== "present" && record.status !== "late") continue;
    earnedSalaryByMember.set(
      record.member_id,
      (earnedSalaryByMember.get(record.member_id) ?? 0) + Number(record.salary_snapshot ?? 0),
    );
  }
  for (const payment of payments ?? []) {
    earnedSalaryByMember.set(
      payment.member_id,
      (earnedSalaryByMember.get(payment.member_id) ?? 0) - Number(payment.amount),
    );
  }
  const totalSalaryPayable = [...earnedSalaryByMember.values()]
    .reduce((total, remaining) => total + Math.max(remaining, 0), 0);
  const recentSessions = sessions?.filter((session) => session.status === "completed").slice(0, 5) ?? [];

  const metrics: Array<{ label: string; description: string; value: string; icon: typeof Users; color: string }> = [
    { label: "Guild Members", description: "Number of active members in this guild.", value: String(memberCount ?? 0), icon: Users, color: "text-emerald-400" },
    { label: "CW Sessions", description: "Club War sessions recorded for this guild.", value: String(cwCount), icon: Swords, color: "text-cyan-400" },
    { label: "TW Sessions", description: "Territory War sessions recorded for this guild.", value: String(twCount), icon: ShieldCheck, color: "text-fuchsia-400" },
    { label: "Total Salary Payable", description: "Outstanding saved role-based salaries for members marked present or late, minus payments already recorded.", value: totalSalaryPayable.toLocaleString(), icon: CircleDollarSign, color: "text-amber-300" },
  ];

  return (
    <GuildShell guildName={guild.name} timezone={guild.timezone} guilds={guilds} activeGuildId={guild.id}>
      <main className="page-enter min-w-0 flex-1">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] bg-[#0a1630]/80 px-4 py-4 sm:px-6">
          <div><p className="text-lg font-semibold">Dashboard</p><p className="mt-1 text-xs text-[#91a1bc]">Welcome back, Guild Commander</p></div>
          <SnapshotRefreshControl asOf={dataAsOf} />
        </header>
        <div className="p-4 sm:p-6">
          <section className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            {metrics.map(({ label, description, value, icon: Icon, color }) => <article key={label} className="app-panel metric-card min-h-28 p-4"><Icon size={17} className={color} /><p className="mt-5 text-2xl font-semibold">{value}</p><p title={description} className="mt-1 text-xs text-[#91a1bc]">{label}</p></article>)}
          </section>
          <section className="mt-3 grid gap-3 xl:grid-cols-2">
            <article className="app-panel min-h-52 p-4"><h2 title="Recurring CW and TW schedules configured for this guild." className="flex items-center gap-2 text-sm font-semibold"><CalendarDays size={15} className="text-sky-400" />Upcoming Wars</h2><UpcomingWarList schedules={upcomingSchedules} page={schedulePage} totalSchedules={totalSchedules} searchParams={searchParams} /></article>
            <article className="app-panel min-h-52 p-4"><h2 title="Salary totals for recent completed wars, based on attended members and their saved role-based salaries." className="flex items-center gap-2 text-sm font-semibold"><CircleDollarSign size={15} className="text-amber-300" />Recent Payroll</h2>{recentSessions.length > 0 ? <div className="mt-5 space-y-3">{recentSessions.map((session) => { const sessionAttendance = attendance?.filter((record) => record.session_id === session.id && (record.status === "present" || record.status === "late")) ?? []; const sessionSalary = sessionAttendance.reduce((total, record) => total + Number(record.salary_snapshot ?? 0), 0); const sessionDate = formatDateInTimeZone(new Date(session.starts_at), guild.timezone); return <div key={session.id} className="flex justify-between border-b border-white/[0.06] pb-3 text-xs last:border-0"><span>{session.war_type} · {sessionDate} · {sessionAttendance.length} attended</span><b title="Total salary payable to members marked present or late for this session." className="text-amber-300">{sessionSalary.toLocaleString()} gold</b></div>; })}</div> : <div className="mt-5 grid min-h-28 place-items-center rounded border border-dashed border-white/[0.09] text-center"><p className="text-xs text-[#8190a9]">No completed war records</p></div>}</article>
          </section>
        </div>
      </main>
    </GuildShell>
  );
}
