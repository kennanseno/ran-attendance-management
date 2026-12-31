import "server-only";

import { cacheLife } from "next/cache";
import { createClient } from "@/lib/supabase/server";

type DashboardSummary = {
  memberCount: number;
  cwCount: number;
  twCount: number;
  totalSalaryPayable: number;
  recentSessions: Array<{
    id: string;
    war_type: "CW" | "TW";
    starts_at: string;
    attended_count: number;
    salary_total: number;
  }>;
};

function parseDashboardSummary(value: unknown): DashboardSummary {
  if (!value || typeof value !== "object") {
    throw new Error("Dashboard summary returned an invalid response.");
  }

  const summary = value as Record<string, unknown>;
  const countFields = ["memberCount", "cwCount", "twCount", "totalSalaryPayable"] as const;
  for (const field of countFields) {
    if (typeof summary[field] !== "number" || !Number.isFinite(summary[field])) {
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
    totalSalaryPayable: summary.totalSalaryPayable as number,
    recentSessions,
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
  ] = await Promise.all([
    supabase.rpc("get_dashboard_summary", { target_guild_id: guildId }),
    supabase.from("war_schedules").select("id, war_type, day_of_week, start_time, end_time", { count: "exact" }).eq("guild_id", guildId).eq("enabled", true).order("day_of_week").order("start_time").range((schedulePage - 1) * 10, schedulePage * 10 - 1),
    supabase.from("members").select("id", { count: "exact", head: true }).eq("guild_id", guildId),
  ]);

  if (summaryError) throw new Error(`Unable to load dashboard summary: ${summaryError.message}`);
  if (scheduleError) throw new Error(`Unable to load upcoming war schedules: ${scheduleError.message}`);
  if (memberCountError) throw new Error(`Unable to load guild member count: ${memberCountError.message}`);
  if (totalMemberCount === null) throw new Error("Unable to load guild member count: the exact count was not returned.");

  return {
    summary: parseDashboardSummary(summary),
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

  const actorIds = [...new Set((entries ?? []).map((entry) => entry.actor_id))];
  const { data: profiles, error: profilesError } = actorIds.length
    ? await supabase.from("profiles").select("id, display_name, discord_id").in("id", actorIds)
    : { data: [], error: null };
  if (profilesError) throw new Error(`Unable to load log actor names: ${profilesError.message}`);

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
