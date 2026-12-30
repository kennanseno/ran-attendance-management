import "server-only";

import { cacheLife } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export async function getDashboardSnapshot(guildId: string, schedulePage: number, refreshKey: string) {
  "use cache: private";
  cacheLife({ stale: 300 });
  void refreshKey;

  const supabase = await createClient();
  const [{ count: memberCount, error: memberError }, { data: sessions, error: sessionsError }, { data: schedules, count: scheduleCount, error: scheduleError }, { data: attendance, error: attendanceError }, { data: payments, error: paymentsError }] = await Promise.all([
    supabase.from("members").select("id", { count: "exact", head: true }).eq("guild_id", guildId).eq("status", "active"),
    supabase.from("war_sessions").select("id, war_type, status, starts_at").eq("guild_id", guildId).order("starts_at", { ascending: false }),
    supabase.from("war_schedules").select("id, war_type, day_of_week, start_time, end_time", { count: "exact" }).eq("guild_id", guildId).eq("enabled", true).order("day_of_week").order("start_time").range((schedulePage - 1) * 10, schedulePage * 10 - 1),
    supabase.from("attendance_records").select("session_id, member_id, status, salary_snapshot").eq("guild_id", guildId),
    supabase.from("member_salary_payments").select("member_id, amount").eq("guild_id", guildId),
  ]);

  if (memberError) throw new Error(`Unable to load dashboard member count: ${memberError.message}`);
  if (sessionsError) throw new Error(`Unable to load dashboard war sessions: ${sessionsError.message}`);
  if (scheduleError) throw new Error(`Unable to load upcoming war schedules: ${scheduleError.message}`);
  if (attendanceError) throw new Error(`Unable to load dashboard attendance: ${attendanceError.message}`);
  if (paymentsError) throw new Error(`Unable to load dashboard payments: ${paymentsError.message}`);

  return { memberCount, sessions, schedules, scheduleCount, attendance, payments, fetchedAt: new Date().toISOString() };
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
