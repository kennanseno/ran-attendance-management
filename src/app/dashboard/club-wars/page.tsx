import { redirect } from "next/navigation";
import { connection } from "next/server";
import { GuildShell } from "@/components/guild-shell";
import { WarsTable } from "@/components/wars-table";
import { SnapshotRefreshControl } from "@/components/snapshot-refresh-control";
import { createClient } from "@/lib/supabase/server";
import { getPageHref, getPageNumber } from "@/lib/pagination";
import { getGuildContext } from "@/lib/guild-context";
import { formatDateTimeInTimeZone } from "@/lib/timezone";
import { getWarsSnapshot } from "@/lib/cached-snapshots";

export const instant = false;

const PAGE_SIZE = 10;

type SearchParams = Record<string, string | string[] | undefined>;

export default async function ClubWarsPage({ searchParams: searchParamsPromise }: {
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
  const { sessions, count, fetchedAt } = await getWarsSnapshot(guild.id, requestedPage, refreshKey);
  const dataAsOf = formatDateTimeInTimeZone(new Date(fetchedAt), guild.timezone);
  const totalSessions = count ?? 0;
  const page = Math.min(requestedPage, Math.max(1, Math.ceil(totalSessions / PAGE_SIZE)));
  if (page !== requestedPage) redirect(getPageHref("/dashboard/club-wars", searchParams, page));

  return (
    <GuildShell guildName={guild.name} timezone={guild.timezone} guilds={guilds} activeGuildId={guild.id}>
      <main className="page-enter min-h-screen p-4 text-[#edf4ff] sm:p-6">
        <div className="mx-auto max-w-6xl">
          <header className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div><p className="text-lg font-semibold">Wars</p><p className="mt-1 text-sm text-[#91a1bc]">CW and TW war sessions</p></div>
            <SnapshotRefreshControl asOf={dataAsOf} />
          </header>
          <WarsTable
            sessions={sessions ?? []}
            timezone={guild.timezone}
            page={page}
            totalSessions={totalSessions}
            searchParams={searchParams}
          />
        </div>
      </main>
    </GuildShell>
  );
}
