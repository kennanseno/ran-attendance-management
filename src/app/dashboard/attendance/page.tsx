import { redirect } from "next/navigation";
import { connection } from "next/server";
import { AttendancePageCards } from "@/components/attendance-page-cards";
import { createClient } from "@/lib/supabase/server";
import { GuildShell } from "@/components/guild-shell";
import { getPageHref, getPageNumber } from "@/lib/pagination";

export const instant = false;

const PAGE_SIZE = 10;

type SearchParams = Record<string, string | string[] | undefined>;

export default async function AttendancePage({ searchParams: searchParamsPromise }: {
  searchParams: Promise<SearchParams>;
}) {
  await connection();
  const searchParams = await searchParamsPromise;
  const requestedPage = getPageNumber(searchParams.page);
  const supabase = await createClient();
  const { data: membership, error: membershipError } = await supabase
    .from("guild_members")
    .select("role, guild:guilds(id, timezone)")
    .limit(1)
    .maybeSingle();

  if (membershipError) throw new Error(`Unable to load guild membership: ${membershipError.message}`);
  if (!membership) redirect("/guilds/new");
  const guild = Array.isArray(membership.guild) ? membership.guild[0] : membership.guild;
  const [{ data: schedules, error: schedulesError }, { data: sessions, count, error: sessionsError }] = await Promise.all([
    supabase.from("war_schedules").select("id, war_type, day_of_week, start_time, end_time").eq("guild_id", guild.id).eq("enabled", true).order("day_of_week").order("start_time"),
    supabase
      .from("war_sessions")
      .select("id, war_type, war_result, status, starts_at, ends_at, attendance_records(member_id, status, salary_snapshot, role_name_snapshot)", { count: "exact" })
      .eq("guild_id", guild.id)
      .order("starts_at", { ascending: false })
      .order("id", { ascending: false })
      .range((requestedPage - 1) * PAGE_SIZE, requestedPage * PAGE_SIZE - 1),
  ]);

  if (schedulesError) throw new Error(`Unable to load war schedules: ${schedulesError.message}`);
  if (sessionsError) throw new Error(`Unable to load attendance sessions: ${sessionsError.message}`);
  const totalSessions = count ?? 0;
  const page = Math.min(requestedPage, Math.max(1, Math.ceil(totalSessions / PAGE_SIZE)));
  if (page !== requestedPage) redirect(getPageHref("/dashboard/attendance", searchParams, page));

  return (
    <GuildShell>
    <main className="page-enter min-h-screen p-4 text-[#edf4ff] sm:p-6">
      <div className="mx-auto max-w-5xl">
        <header className="mb-5"><p className="text-lg font-semibold">Attendance</p><p className="mt-1 text-sm text-[#91a1bc]">Create and review guild war attendance sessions</p></header>
        <AttendancePageCards
          guildId={guild.id}
          timezone={guild.timezone}
          schedules={schedules ?? []}
          sessions={sessions ?? []}
          page={page}
          totalSessions={totalSessions}
          searchParams={searchParams}
          canManage={membership.role !== "read_only"}
        />
      </div>
    </main>
    </GuildShell>
  );
}
