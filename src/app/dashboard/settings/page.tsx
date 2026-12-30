import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { GuildSettingsEditor } from "@/components/guild-settings-editor";
import { getGuildContext } from "@/lib/guild-context";
import { getGuildSettingsSnapshot } from "@/lib/cached-snapshots";

export const instant = false;

export default async function GuildSettingsPage({ searchParams: searchParamsPromise }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await connection();
  const searchParams = await searchParamsPromise;
  const supabase = await createClient();
  const { membership, guilds } = await getGuildContext(supabase);

  if (!membership) redirect("/guilds/new");
  const guild = membership.guild;
  const refreshKey = Array.isArray(searchParams._refresh) ? searchParams._refresh[0] : searchParams._refresh ?? "";
  const justSaved = searchParams._saved === "1";
  const { schedules, roles } = await getGuildSettingsSnapshot(guild.id, refreshKey);

  const editableRoles = (roles ?? []).map((role) => ({
    id: role.id,
    name: role.name,
    salaries: (role.role_salaries ?? [])
      .filter((salary) => salary.effective_to === null)
      .map((salary) => ({ war_type: salary.war_type as "CW" | "TW", win_amount: Number(salary.win_amount), lose_amount: Number(salary.lose_amount) })),
  }));

  return (
    <GuildSettingsEditor
      key={`${guild.id}:${refreshKey}`}
      guild={guild}
      guilds={guilds}
      accessRole={membership.role}
      initialStatus={justSaved ? "All guild settings saved." : ""}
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
