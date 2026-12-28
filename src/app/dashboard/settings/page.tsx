import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { GuildSettingsEditor } from "@/components/guild-settings-editor";

export const instant = false;

export default async function GuildSettingsPage() {
  await connection();
  const supabase = await createClient();
  const { data: membership } = await supabase
    .from("guild_members")
    .select("role, guild:guilds(id, name, timezone)")
    .limit(1)
    .maybeSingle();

  if (!membership) redirect("/guilds/new");
  const guild = Array.isArray(membership.guild) ? membership.guild[0] : membership.guild;

  const [{ data: schedules }, { data: roles }] = await Promise.all([
    supabase.from("war_schedules").select("id, war_type, day_of_week, start_time, end_time, enabled").eq("guild_id", guild.id).order("day_of_week").order("start_time"),
    supabase.from("guild_roles").select("id, name, role_salaries(war_type, win_amount, lose_amount, effective_to, effective_from)").eq("guild_id", guild.id).is("deleted_at", null).order("sort_order").order("name"),
  ]);

  const editableRoles = (roles ?? []).map((role) => ({
    id: role.id,
    name: role.name,
    salaries: (role.role_salaries ?? [])
      .filter((salary) => salary.effective_to === null)
      .map((salary) => ({ war_type: salary.war_type as "CW" | "TW", win_amount: Number(salary.win_amount), lose_amount: Number(salary.lose_amount) })),
  }));

  return (
    <GuildSettingsEditor
      guild={guild}
      accessRole={membership.role}
      schedules={(schedules ?? []).map((schedule) => ({
        id: schedule.id,
        war_type: schedule.war_type,
        day_of_week: schedule.day_of_week,
        start_time: schedule.start_time,
        end_time: schedule.end_time,
      }))}
      roles={editableRoles}
    />
  );
}
