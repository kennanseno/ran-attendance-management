import { redirect } from "next/navigation";
import { connection } from "next/server";
import { GuildShell } from "@/components/guild-shell";
import { ServerPaginationControls } from "@/components/server-pagination-controls";
import { SnapshotRefreshControl } from "@/components/snapshot-refresh-control";
import { createClient } from "@/lib/supabase/server";
import { getPageHref, getPageNumber } from "@/lib/pagination";
import { formatDateTimeInTimeZone, formatWarDateTimeInTimeZone } from "@/lib/timezone";
import { getGuildContext } from "@/lib/guild-context";
import { getLogsSnapshot } from "@/lib/cached-snapshots";

export const instant = false;

const PAGE_SIZE = 20;

type SearchParams = Record<string, string | string[] | undefined>;

type AuditEntry = {
  id: string;
  actor_id: string;
  action: string;
  entity_type: string;
  entity_id: string | null;
  before_data: Record<string, unknown> | null;
  after_data: Record<string, unknown> | null;
  reason: string | null;
  created_at: string;
};

function formatAction(action: string) {
  return action
    .split(".")
    .map((part) => part.replaceAll("_", " "))
    .join(" · ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

const fieldLabels: Record<string, string> = {
  display_name: "Member name",
  name: "Name",
  status: "Status",
  role: "Access level",
  role_name_snapshot: "Role",
  war_type: "War type",
  war_result: "War result",
  starts_at: "Start time",
  ends_at: "End time",
  day_of_week: "Scheduled day",
  start_time: "Start time",
  end_time: "End time",
  enabled: "Schedule",
  salary_snapshot: "Saved salary",
  win_amount: "Win salary",
  lose_amount: "Loss salary",
  effective_from: "Salary effective from",
  effective_to: "Salary effective until",
  amount: "Payment amount",
  timezone: "Timezone",
};

const dayNames = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function formatFieldValue(field: string, value: unknown, timezone: string): string {
  if (value === null || value === undefined || value === "") return "not set";
  if (typeof value === "boolean") {
    if (field === "enabled") return value ? "enabled" : "disabled";
    return value ? "yes" : "no";
  }
  if (field === "day_of_week" && typeof value === "number") return dayNames[value] ?? String(value);
  if (["salary_snapshot", "win_amount", "lose_amount", "amount"].includes(field) && typeof value === "number") {
    return `${value.toLocaleString()} gold`;
  }
  if (["starts_at", "ends_at", "effective_from", "effective_to"].includes(field) && typeof value === "string") {
    const date = new Date(value);
    if (!Number.isNaN(date.getTime())) {
      return ["starts_at", "ends_at"].includes(field)
        ? formatWarDateTimeInTimeZone(date, timezone)
        : formatDateTimeInTimeZone(date, timezone);
    }
  }
  if (typeof value === "string") {
    if (field === "war_result") return value === "win" ? "Won" : value === "lose" ? "Lost" : value;
    if (field === "status" || field === "role") {
      return value.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
    }
    return value;
  }
  return String(value);
}

function getVisibleFields(data: Record<string, unknown>, timezone: string) {
  return Object.entries(data)
    .filter(([field]) => field in fieldLabels)
    .map(([field, value]) => ({
      field,
      label: fieldLabels[field] ?? field.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase()),
      value: formatFieldValue(field, value, timezone),
    }));
}

function summarize(entry: AuditEntry) {
  const data = entry.after_data ?? entry.before_data;
  if (!data) return "this record";

  const title = data.display_name ?? data.name ?? data.role_name_snapshot ?? data.war_type;
  if (typeof title === "string" && title.trim()) return title;
  return "this record";
}

function describeChange(entry: AuditEntry, timezone: string, targetName?: string) {
  const action = entry.action.split(".").at(-1);
  const entity = entry.entity_type.replaceAll("_", " ");
  const title = summarize(entry);
  const subject = title === "this record" ? entity : `${entity} “${title}”`;
  const before = entry.before_data ? getVisibleFields(entry.before_data, timezone) : [];
  const after = entry.after_data ? getVisibleFields(entry.after_data, timezone) : [];

  if (
    action === "updated"
    && entry.entity_type === "guild_user"
    && entry.before_data
    && entry.after_data
    && typeof entry.before_data.role === "string"
    && typeof entry.after_data.role === "string"
    && entry.before_data.role !== entry.after_data.role
  ) {
    const user = targetName ?? "Unknown user";
    return `Changed ${user}'s access from ${formatFieldValue("role", entry.before_data.role, timezone)} to ${formatFieldValue("role", entry.after_data.role, timezone)}.`;
  }

  if (action === "updated" && entry.before_data && entry.after_data) {
    const changes = after.flatMap((field) => {
      const previous = before.find((candidate) => candidate.field === field.field);
      return previous && previous.value !== field.value
        ? [`${field.label.toLowerCase()} changed from ${previous.value} to ${field.value}`]
        : [];
    });
    const sentence = changes.length
      ? `Changed ${subject}: ${changes.join("; ")}.`
      : `Updated ${subject}.`;
    return entry.reason ? `${sentence} Reason: ${entry.reason}` : sentence;
  }

  if (action === "created") {
    const details = after
      .filter((field) => field.value !== title)
      .slice(0, 3)
      .map((field) => `${field.label}: ${field.value}`);
    const sentence = details.length
      ? `Added ${subject} (${details.join("; ")}).`
      : `Added ${subject}.`;
    return entry.reason ? `${sentence} Reason: ${entry.reason}` : sentence;
  }

  if (action === "deleted") {
    const sentence = `Removed ${subject}.`;
    return entry.reason ? `${sentence} Reason: ${entry.reason}` : sentence;
  }

  if (entry.reason) return `${entry.reason}`;
  if (after.length) {
    return `Recorded ${subject}: ${after.slice(0, 3).map((field) => `${field.label} ${field.value}`).join("; ")}.`;
  }
  return `${formatAction(entry.action)} for ${subject}.`;
}

export default async function LogsPage({ searchParams: searchParamsPromise }: {
  searchParams: Promise<SearchParams>;
}) {
  await connection();
  const searchParams = await searchParamsPromise;
  const requestedPage = getPageNumber(searchParams.page);
  const supabase = await createClient();
  const { membership, guilds } = await getGuildContext(supabase);
  if (!membership) redirect("/guilds/new");
  const guild = membership.guild;
  const refreshKey = Array.isArray(searchParams._refresh) ? searchParams._refresh[0] : searchParams._refresh ?? "";
  const { entries, count, profiles, fetchedAt } = await getLogsSnapshot(guild.id, requestedPage, refreshKey);
  const totalEntries = count ?? 0;
  const totalPages = Math.max(1, Math.ceil(totalEntries / PAGE_SIZE));
  const page = Math.min(requestedPage, totalPages);
  if (page !== requestedPage) redirect(getPageHref("/dashboard/logs", searchParams, page));

  const typedEntries = (entries ?? []) as AuditEntry[];
  const dataAsOf = formatDateTimeInTimeZone(new Date(fetchedAt), guild.timezone);
  const actorsById = new Map((profiles ?? []).map((profile) => [
    profile.id,
    profile.display_name || profile.discord_id || `Discord user ${profile.id.slice(0, 8)}`,
  ]));
  const usersById = actorsById;

  return (
    <GuildShell guildName={guild.name} timezone={guild.timezone} guilds={guilds} activeGuildId={guild.id}>
      <main className="page-enter min-h-screen p-4 text-[#edf4ff] sm:p-6">
        <div className="mx-auto max-w-6xl">
          <header className="mb-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-lg font-semibold">Admin Activity Logs</p>
                <p className="mt-1 text-sm text-[#91a1bc]">A trace of guild changes and administrative actions.</p>
              </div>
              <SnapshotRefreshControl asOf={dataAsOf} />
            </div>
          </header>

          <section className="app-panel overflow-x-auto">
            {totalEntries > 0 ? (
              <table className="w-full min-w-[640px] border-collapse text-left text-sm">
                <thead className="bg-white/[0.025] text-[#91a1bc]">
                  <tr>
                    <th className="px-4 py-3 font-medium">When</th>
                    <th className="px-4 py-3 font-medium">By</th>
                    <th className="px-4 py-3 font-medium">Change</th>
                  </tr>
                </thead>
                <tbody>
                  {typedEntries.map((entry) => (
                    <tr key={entry.id} className="border-t border-white/[0.07] align-top">
                      <td className="whitespace-nowrap px-4 py-3 text-[#91a1bc]">
                        {formatDateTimeInTimeZone(new Date(entry.created_at), guild.timezone)}
                      </td>
                      <td className="px-4 py-3 font-medium">{actorsById.get(entry.actor_id) ?? "Unknown user"}</td>
                      <td className="max-w-[680px] px-4 py-3">
                        <p className="break-words leading-6 text-[#b9c6da]">{describeChange(
                          entry,
                          guild.timezone,
                          entry.entity_type === "guild_user" && entry.entity_id
                            ? usersById.get(entry.entity_id)
                            : undefined,
                        )}</p>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="p-6 text-sm text-[#91a1bc]">No administrative changes have been recorded yet.</p>
            )}
            <ServerPaginationControls
              pathname="/dashboard/logs"
              searchParams={searchParams}
              page={page}
              pageSize={PAGE_SIZE}
              totalItems={totalEntries}
            />
          </section>
        </div>
      </main>
    </GuildShell>
  );
}
