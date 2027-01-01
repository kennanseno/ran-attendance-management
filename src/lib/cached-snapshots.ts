import "server-only";

import { cacheLife } from "next/cache";
import { createClient } from "@/lib/supabase/server";

type DashboardSummary = {
  memberCount: number;
  cwCount: number;
  twCount: number;
  totalSalaryPaid: number;
  totalSalaryPayable: number;
  recentSessions: Array<{
    id: string;
    war_type: "CW" | "TW";
    starts_at: string;
    attended_count: number;
    salary_total: number;
  }>;
};

type DashboardInsights = {
  attendanceRecordCount: number;
  attendedRecordCount: number;
  attendanceRate: number | null;
  attendanceTrendAvailable: boolean;
  previousAttendanceRecordCount: number | null;
  previousAttendedRecordCount: number | null;
  previousAttendanceRate: number | null;
  topSalaryPayable: Array<{
    id: string;
    display_name: string;
    status: "active" | "inactive";
    amount: number;
  }>;
  mostPresentMembers: Array<{
    id: string;
    display_name: string;
    status: "active" | "inactive";
    attendedCount: number;
  }>;
};

type DashboardSessionResults = {
  cwWins: number;
  cwLosses: number;
  twWins: number;
  twLosses: number;
};

function parseDashboardSummary(value: unknown): DashboardSummary {
  if (!value || typeof value !== "object") {
    throw new Error("Dashboard summary returned an invalid response.");
  }

  const summary = value as Record<string, unknown>;
  const countFields = ["memberCount", "cwCount", "twCount"] as const;
  for (const field of countFields) {
    if (typeof summary[field] !== "number" || !Number.isFinite(summary[field])) {
      throw new Error(`Dashboard summary returned an invalid ${field}.`);
    }
  }
  for (const field of ["totalSalaryPaid", "totalSalaryPayable"] as const) {
    if (typeof summary[field] !== "number" || !Number.isFinite(summary[field]) || summary[field] < 0) {
      throw new Error(`Dashboard summary returned an invalid ${field}.`);
    }
  }
  if (!Array.isArray(summary.recentSessions)) {
    throw new Error("Dashboard summary returned invalid recent sessions.");
  }

  const recentSessions = summary.recentSessions.map((session): DashboardSummary["recentSessions"][number] => {
    if (!session || typeof session !== "object") {
      throw new Error("Dashboard summary returned an invalid recent session.");
    }
    const item = session as Record<string, unknown>;
    if (
      typeof item.id !== "string"
      || (item.war_type !== "CW" && item.war_type !== "TW")
      || typeof item.starts_at !== "string"
      || typeof item.attended_count !== "number"
      || !Number.isFinite(item.attended_count)
      || typeof item.salary_total !== "number"
      || !Number.isFinite(item.salary_total)
    ) {
      throw new Error("Dashboard summary returned an invalid recent session.");
    }
    return {
      id: item.id,
      war_type: item.war_type,
      starts_at: item.starts_at,
      attended_count: item.attended_count,
      salary_total: item.salary_total,
    };
  });

  return {
    memberCount: summary.memberCount as number,
    cwCount: summary.cwCount as number,
    twCount: summary.twCount as number,
    totalSalaryPaid: summary.totalSalaryPaid as number,
    totalSalaryPayable: summary.totalSalaryPayable as number,
    recentSessions,
  };
}

function parseDashboardInsights(value: unknown): DashboardInsights {
  if (!value || typeof value !== "object") {
    throw new Error("Dashboard insights returned an invalid response.");
  }

  const insights = value as Record<string, unknown>;
  if (
    typeof insights.attendanceRecordCount !== "number"
    || !Number.isInteger(insights.attendanceRecordCount)
    || insights.attendanceRecordCount < 0
    || typeof insights.attendedRecordCount !== "number"
    || !Number.isInteger(insights.attendedRecordCount)
    || insights.attendedRecordCount < 0
    || insights.attendedRecordCount > insights.attendanceRecordCount
    || (insights.attendanceRate !== null
      && (typeof insights.attendanceRate !== "number"
        || !Number.isFinite(insights.attendanceRate)
        || insights.attendanceRate < 0
        || insights.attendanceRate > 100))
    || !Array.isArray(insights.topSalaryPayable)
    || insights.topSalaryPayable.length > 5
    || !Array.isArray(insights.mostPresentMembers)
    || insights.mostPresentMembers.length > 5
  ) {
    throw new Error("Dashboard insights returned invalid attendance or salary data.");
  }

  const trendFields = [
    insights.previousAttendanceRecordCount,
    insights.previousAttendedRecordCount,
    insights.previousAttendanceRate,
  ];
  const attendanceTrendAvailable = trendFields.some((field) => field !== undefined);
  if (attendanceTrendAvailable && (
    typeof insights.previousAttendanceRecordCount !== "number"
    || !Number.isInteger(insights.previousAttendanceRecordCount)
    || insights.previousAttendanceRecordCount < 0
    || typeof insights.previousAttendedRecordCount !== "number"
    || !Number.isInteger(insights.previousAttendedRecordCount)
    || insights.previousAttendedRecordCount < 0
    || insights.previousAttendedRecordCount > insights.previousAttendanceRecordCount
    || (insights.previousAttendanceRecordCount === 0 && insights.previousAttendanceRate !== null)
    || (insights.previousAttendanceRecordCount > 0
      && (typeof insights.previousAttendanceRate !== "number"
        || !Number.isFinite(insights.previousAttendanceRate)
        || insights.previousAttendanceRate < 0
        || insights.previousAttendanceRate > 100))
  )) {
    throw new Error("Dashboard insights returned invalid previous-period attendance data.");
  }

  const topSalaryPayable = insights.topSalaryPayable.map((value): DashboardInsights["topSalaryPayable"][number] => {
    if (!value || typeof value !== "object") {
      throw new Error("Dashboard insights returned an invalid salary record.");
    }
    const member = value as Record<string, unknown>;
    if (
      typeof member.id !== "string"
      || typeof member.display_name !== "string"
      || (member.status !== "active" && member.status !== "inactive")
      || typeof member.amount !== "number"
      || !Number.isFinite(member.amount)
      || member.amount <= 0
    ) {
      throw new Error("Dashboard insights returned an invalid salary record.");
    }
    return {
      id: member.id,
      display_name: member.display_name,
      status: member.status,
      amount: member.amount,
    };
  });
  const mostPresentMembers = insights.mostPresentMembers.map((value): DashboardInsights["mostPresentMembers"][number] => {
    if (!value || typeof value !== "object") {
      throw new Error("Dashboard insights returned an invalid attendance record.");
    }
    const member = value as Record<string, unknown>;
    if (
      typeof member.id !== "string"
      || typeof member.display_name !== "string"
      || (member.status !== "active" && member.status !== "inactive")
      || typeof member.attended_count !== "number"
      || !Number.isInteger(member.attended_count)
      || member.attended_count < 1
    ) {
      throw new Error("Dashboard insights returned an invalid attendance record.");
    }
    return {
      id: member.id,
      display_name: member.display_name,
      status: member.status,
      attendedCount: member.attended_count,
    };
  });

  return {
    attendanceRecordCount: insights.attendanceRecordCount,
    attendedRecordCount: insights.attendedRecordCount,
    attendanceRate: insights.attendanceRate as number | null,
    attendanceTrendAvailable,
    previousAttendanceRecordCount: attendanceTrendAvailable ? insights.previousAttendanceRecordCount as number : null,
    previousAttendedRecordCount: attendanceTrendAvailable ? insights.previousAttendedRecordCount as number : null,
    previousAttendanceRate: attendanceTrendAvailable ? insights.previousAttendanceRate as number | null : null,
    topSalaryPayable,
    mostPresentMembers,
  };
}

function parseDashboardSessionResults(value: unknown): DashboardSessionResults {
  if (!value || typeof value !== "object") {
    throw new Error("Dashboard session results returned an invalid response.");
  }

  const results = value as Record<string, unknown>;
  const countFields = ["cwWins", "cwLosses", "twWins", "twLosses"] as const;
  for (const field of countFields) {
    if (typeof results[field] !== "number" || !Number.isInteger(results[field]) || results[field] < 0) {
      throw new Error(`Dashboard session results returned an invalid ${field}.`);
    }
  }

  return {
    cwWins: results.cwWins as number,
    cwLosses: results.cwLosses as number,
    twWins: results.twWins as number,
    twLosses: results.twLosses as number,
  };
}

export async function getDashboardSnapshot(guildId: string, schedulePage: number, refreshKey: string) {
  "use cache: private";
  cacheLife({ stale: 300 });
  void refreshKey;

  const supabase = await createClient();
  const [
    { data: summary, error: summaryError },
    { data: schedules, count: scheduleCount, error: scheduleError },
    { count: totalMemberCount, error: memberCountError },
    { data: insightsData, error: insightsError },
    { data: sessionResultsData, error: sessionResultsError },
  ] = await Promise.all([
    supabase.rpc("get_dashboard_summary", { target_guild_id: guildId }),
    supabase.from("war_schedules").select("id, war_type, day_of_week, start_time, end_time", { count: "exact" }).eq("guild_id", guildId).eq("enabled", true).order("day_of_week").order("start_time").range((schedulePage - 1) * 10, schedulePage * 10 - 1),
    supabase.from("members").select("id", { count: "exact", head: true }).eq("guild_id", guildId),
    supabase.rpc("get_dashboard_insights", { target_guild_id: guildId }),
    supabase.rpc("get_dashboard_session_results", { target_guild_id: guildId }),
  ]);

  if (summaryError) throw new Error(`Unable to load dashboard summary: ${summaryError.message}`);
  if (scheduleError) throw new Error(`Unable to load upcoming war schedules: ${scheduleError.message}`);
  if (memberCountError) throw new Error(`Unable to load guild member count: ${memberCountError.message}`);
  if (insightsError) throw new Error(`Unable to load dashboard insights: ${insightsError.message}`);
  if (sessionResultsError) throw new Error(`Unable to load dashboard session results: ${sessionResultsError.message}`);
  if (totalMemberCount === null) throw new Error("Unable to load guild member count: the exact count was not returned.");

  return {
    summary: parseDashboardSummary(summary),
    insights: parseDashboardInsights(insightsData),
    sessionResults: parseDashboardSessionResults(sessionResultsData),
    totalMemberCount,
    schedules,
    scheduleCount,
    fetchedAt: new Date().toISOString(),
  };
}

export async function getWarsSnapshot(guildId: string, page: number, refreshKey: string) {
  "use cache: private";
  cacheLife({ stale: 300 });
  void refreshKey;

  const supabase = await createClient();
  const { data: sessions, count, error } = await supabase
    .from("war_sessions")
    .select("id, war_type, status, war_result, starts_at, ends_at, attendance_records(status)", { count: "exact" })
    .eq("guild_id", guildId)
    .order("starts_at", { ascending: false })
    .order("id", { ascending: false })
    .range((page - 1) * 10, page * 10 - 1);

  if (error) throw new Error(`Unable to load war sessions: ${error.message}`);
  return { sessions, count, fetchedAt: new Date().toISOString() };
}

export async function getLogsSnapshot(guildId: string, page: number, refreshKey: string) {
  "use cache: private";
  cacheLife({ stale: 300 });
  void refreshKey;

  const supabase = await createClient();
  const { data: entries, count, error } = await supabase
    .from("audit_entries")
    .select("id, actor_id, action, entity_type, entity_id, before_data, after_data, reason, created_at", { count: "exact" })
    .eq("guild_id", guildId)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .range((page - 1) * 20, page * 20 - 1);

  if (error) throw new Error(`Unable to load admin activity logs: ${error.message}`);

  const profileIds = [...new Set((entries ?? []).flatMap((entry) => [
    entry.actor_id,
    ...(entry.entity_type === "guild_user" && entry.entity_id ? [entry.entity_id] : []),
  ]))];
  const { data: profiles, error: profilesError } = profileIds.length
    ? await supabase.from("profiles").select("id, display_name, discord_id").in("id", profileIds)
    : { data: [], error: null };
  if (profilesError) throw new Error(`Unable to load log user names: ${profilesError.message}`);

  return { entries, count, profiles, fetchedAt: new Date().toISOString() };
}

export async function getGuildSettingsSnapshot(guildId: string, refreshKey: string) {
  "use cache: private";
  cacheLife({ stale: 300 });
  void refreshKey;

  const supabase = await createClient();
  const [{ data: schedules, error: schedulesError }, { data: roles, error: rolesError }] = await Promise.all([
    supabase.from("war_schedules").select("id, war_type, day_of_week, start_time, end_time, enabled").eq("guild_id", guildId).order("day_of_week").order("start_time"),
    supabase.from("guild_roles").select("id, name, role_salaries(war_type, win_amount, lose_amount, effective_to, effective_from)").eq("guild_id", guildId).is("deleted_at", null).order("sort_order").order("name"),
  ]);

  if (schedulesError) throw new Error(`Unable to load guild schedules: ${schedulesError.message}`);
  if (rolesError) throw new Error(`Unable to load guild roles and salaries: ${rolesError.message}`);
  return { schedules, roles };
}
