import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Banknote, CalendarDays, CircleDollarSign, Swords, TrendingDown, TrendingUp, Users } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { GuildShell } from "@/components/guild-shell";
import { UpcomingWarList } from "@/components/upcoming-war-list";
import { SnapshotRefreshControl } from "@/components/snapshot-refresh-control";
import { AbsentMembersReview } from "@/components/absent-members-review";
import { addDaysToDate, formatWarDateInTimeZone, formatDateTimeInTimeZone, getDateTimeInTimeZone } from "@/lib/timezone";
import { getPageHref, getPageNumber } from "@/lib/pagination";
import type { PaginationSearchParams } from "@/lib/pagination";
import { getGuildContext } from "@/lib/guild-context";
import { getDashboardSnapshot } from "@/lib/cached-snapshots";

export const instant = false;

const SCHEDULE_PAGE_SIZE = 10;

function firstValue(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

export default async function Dashboard({ searchParams: searchParamsPromise }: {
  searchParams: Promise<PaginationSearchParams>;
}) {
  await connection();
  const searchParams = await searchParamsPromise;
  const requestedSchedulePage = getPageNumber(searchParams.page);
  const supabase = await createClient();
  const { membership, guilds, user } = await getGuildContext(supabase);
  if (!membership) {
    redirect("/guilds/new");
  }

  const discordName = [user.user_metadata.full_name, user.user_metadata.name]
    .find((name): name is string => typeof name === "string" && name.trim().length > 0)
    ?.trim();
  const guild = membership.guild;
  const refreshKey = firstValue(searchParams._refresh) ?? "";
  const { summary, insights, sessionResults, totalMemberCount, schedules, scheduleCount, fetchedAt } = await getDashboardSnapshot(guild.id, requestedSchedulePage, refreshKey);
  const dataAsOf = formatDateTimeInTimeZone(new Date(fetchedAt), guild.timezone);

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

  const metrics: Array<{ label: string; description: string; value: string; detail?: string; icon: typeof Users; color: string }> = [
    { label: "Guild Members", description: "Total members in this guild, including inactive members.", value: String(totalMemberCount), detail: `${summary.memberCount} active`, icon: Users, color: "text-emerald-400" },
    { label: "CW Sessions", description: "Club War sessions recorded for this guild.", value: String(summary.cwCount), detail: `${sessionResults.cwWins} wins · ${sessionResults.cwLosses} losses`, icon: Swords, color: "text-cyan-400" },
    { label: "Gold Paid to Members", description: "Total gold recorded as paid to members across all salary payments.", value: summary.totalSalaryPaid.toLocaleString(), icon: Banknote, color: "text-emerald-300" },
    { label: "Total Salary Payable", description: "Unpaid earned salary from saved attendance snapshots, minus payments already recorded.", value: summary.totalSalaryPayable.toLocaleString(), icon: CircleDollarSign, color: "text-amber-300" },
  ];
  const attendanceRateChange = insights.attendanceTrendAvailable
    && insights.attendanceRate !== null
    && insights.previousAttendanceRate !== null
    ? Number((insights.attendanceRate - insights.previousAttendanceRate).toFixed(1))
    : null;
  const AttendanceTrendIcon = attendanceRateChange === null
    ? null
    : attendanceRateChange > 0
      ? TrendingUp
      : attendanceRateChange < 0
        ? TrendingDown
        : null;

  return (
    <GuildShell guildName={guild.name} timezone={guild.timezone} guilds={guilds} activeGuildId={guild.id}>
      <main className="page-enter min-w-0 flex-1">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] bg-[#0a1630]/80 px-4 py-4 sm:px-6">
          <div><p className="text-lg font-semibold">Dashboard</p><p className="mt-1 text-xs text-[#91a1bc]">Welcome back, {discordName ?? "Guild Commander"}</p></div>
          <SnapshotRefreshControl asOf={dataAsOf} />
        </header>
        <div className="p-4 sm:p-6">
          <section className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            {metrics.map(({ label, description, value, detail, icon: Icon, color }) => <article key={label} className="app-panel metric-card min-h-28 p-4"><Icon size={17} className={color} /><p className="mt-5 text-2xl font-semibold">{value}</p><p title={description} className="mt-1 text-xs text-[#91a1bc]">{label}</p>{detail && <p className="mt-1 text-xs font-medium text-emerald-300">{detail}</p>}</article>)}
          </section>
          {membership.role !== "read_only" && <section className="mt-3"><AbsentMembersReview guildId={guild.id} timezone={guild.timezone} /></section>}
          <section className={`mt-3 grid gap-3 ${membership.role === "read_only" ? "xl:grid-cols-2" : "xl:grid-cols-3"}`}>
            <article className="app-panel min-h-40 p-4">
              <h2 title="Percentage of recorded roster entries marked Present across completed wars in the last 30 days. Each entry counts one member for one war." className="text-sm font-semibold">
                War attendance rate · last 30 days
              </h2>
              <p className="mt-4 text-3xl font-semibold text-cyan-300">
                {insights.attendanceRate === null ? "—" : `${insights.attendanceRate}%`}
              </p>
              <p className="mt-1 text-xs text-[#91a1bc]">
                {insights.attendanceRecordCount === 0
                  ? "No roster entries in completed wars during the last 30 days."
                  : `${insights.attendedRecordCount.toLocaleString()} of ${insights.attendanceRecordCount.toLocaleString()} roster entries were Present.`}
              </p>
              <p className={`mt-2 inline-flex items-center gap-1.5 text-xs ${
                attendanceRateChange === null
                  ? "text-[#8190a9]"
                  : attendanceRateChange > 0
                    ? "text-emerald-300"
                    : attendanceRateChange < 0
                      ? "text-rose-300"
                      : "text-[#b9c6da]"
              }`}>
                {AttendanceTrendIcon && <AttendanceTrendIcon size={14} aria-hidden="true" />}
                {!insights.attendanceTrendAvailable
                  ? "Trend comparison unavailable until the dashboard database update is applied."
                  : attendanceRateChange === null
                  ? insights.previousAttendanceRecordCount === 0
                    ? "No previous-period data to compare."
                    : "No recent data to compare."
                  : `${attendanceRateChange > 0 ? "+" : ""}${attendanceRateChange} percentage points vs previous 30 days (${insights.previousAttendanceRate}%).`}
              </p>
            </article>
            {membership.role !== "read_only" && <article className="app-panel min-h-40 p-4">
              <h2 title="Ranked by attendance marked present across all completed war sessions." className="text-sm font-semibold">
                Top 5 most present members
              </h2>
              <p className="mt-1 text-xs text-[#8190a9]">All completed war sessions · present</p>
              {insights.mostPresentMembers.length > 0
                ? <ol className="mt-3 space-y-2">
                  {insights.mostPresentMembers.map((member, index) => (
                    <li key={member.id} className="flex items-center justify-between gap-3 border-b border-white/[0.06] pb-2 text-xs last:border-0">
                      <span className="min-w-0 truncate text-[#b9c6da]">
                        <span className="mr-2 text-[#8190a9]">{index + 1}.</span>
                        {member.display_name}
                        {member.status === "inactive" && <span className="ml-2 text-[#8190a9]">(Inactive)</span>}
                      </span>
                      <strong className="shrink-0 text-emerald-300">
                        {member.attendedCount} {member.attendedCount === 1 ? "war" : "wars"}
                      </strong>
                    </li>
                  ))}
                </ol>
                : <p className="mt-4 text-xs text-[#8190a9]">No attendance in completed war sessions yet.</p>}
            </article>}
            <article className="app-panel min-h-40 p-4">
              <h2 title="Based on saved attendance salary amounts minus recorded payments, including inactive members." className="flex items-center gap-2 text-sm font-semibold">
                <CircleDollarSign size={15} className="text-amber-300" />
                Top 5 unpaid salary balances
              </h2>
              <p className="mt-1 text-xs text-[#8190a9]">Saved attendance earnings minus recorded payments.</p>
              {insights.topSalaryPayable.length > 0
                ? <ol className="mt-3 space-y-2">
                  {insights.topSalaryPayable.map((member, index) => (
                    <li key={member.id} className="flex items-center justify-between gap-3 border-b border-white/[0.06] pb-2 text-xs last:border-0">
                      <span className="min-w-0 truncate text-[#b9c6da]">
                        <span className="mr-2 text-[#8190a9]">{index + 1}.</span>
                        {member.display_name}
                        {member.status === "inactive" && <span className="ml-2 text-[#8190a9]">(Inactive)</span>}
                      </span>
                      <strong className="shrink-0 text-amber-300">{member.amount.toLocaleString()} gold</strong>
                    </li>
                  ))}
                </ol>
                : <p className="mt-4 text-xs text-[#8190a9]">No unpaid salary balances.</p>}
            </article>
          </section>
          <section className="mt-3 grid gap-3 xl:grid-cols-2">
            <article className="app-panel min-h-52 p-4"><h2 title="Recurring CW and TW schedules configured for this guild." className="flex items-center gap-2 text-sm font-semibold"><CalendarDays size={15} className="text-sky-400" />Upcoming Wars</h2><UpcomingWarList schedules={upcomingSchedules} page={schedulePage} totalSchedules={totalSchedules} searchParams={searchParams} /></article>
            <article className="app-panel min-h-52 p-4"><h2 title="Salary totals for recent completed wars, based on saved historical attendance amounts." className="flex items-center gap-2 text-sm font-semibold"><CircleDollarSign size={15} className="text-amber-300" />Recent Payroll</h2>{summary.recentSessions.length > 0 ? <div className="mt-5 space-y-3">{summary.recentSessions.map((session) => { const sessionDate = formatWarDateInTimeZone(new Date(session.starts_at), guild.timezone); return <div key={session.id} className="flex justify-between border-b border-white/[0.06] pb-3 text-xs last:border-0"><span>{session.war_type} · {sessionDate} · {session.attended_count} attended</span><b title="Total saved salary for members marked present for this session." className="text-amber-300">{session.salary_total.toLocaleString()} gold</b></div>; })}</div> : <div className="mt-5 grid min-h-28 place-items-center rounded border border-dashed border-white/[0.09] text-center"><p className="text-xs text-[#8190a9]">No completed war records</p></div>}</article>
          </section>
        </div>
      </main>
    </GuildShell>
  );
}
