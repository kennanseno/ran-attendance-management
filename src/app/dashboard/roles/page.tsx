import { redirect } from "next/navigation";
import { connection } from "next/server";
import { GuildShell, type GuildAccessRole } from "@/components/guild-shell";
import { GuildRolesManager, type GuildInvitation, type GuildUser } from "@/components/guild-roles-manager";
import { createClient } from "@/lib/supabase/server";
import { getPageHref, getPageNumber, type PaginationSearchParams } from "@/lib/pagination";

export const instant = false;

const PAGE_SIZE = 20;
const USERS_PAGE_PARAM = "users_page";
const INVITATIONS_PAGE_PARAM = "invitations_page";

export default async function GuildRolesPage({ searchParams: searchParamsPromise }: {
  searchParams: Promise<PaginationSearchParams>;
}) {
  await connection();
  const searchParams = await searchParamsPromise;
  const requestedUsersPage = getPageNumber(searchParams[USERS_PAGE_PARAM]);
  const requestedInvitationsPage = getPageNumber(searchParams[INVITATIONS_PAGE_PARAM]);
  const supabase = await createClient();
  const { data: membership, error: membershipError } = await supabase
    .from("guild_members")
    .select("role, guild:guilds(id, name, timezone)")
    .limit(1)
    .maybeSingle();

  if (membershipError) throw new Error(`Unable to load guild membership: ${membershipError.message}`);
  if (!membership) redirect("/guilds/new");

  const guild = Array.isArray(membership.guild) ? membership.guild[0] : membership.guild;
  const accessRole = membership.role as GuildAccessRole;
  const canManage = accessRole !== "read_only";
  const [{ data: guildMembers, count: usersCount, error: guildMembersError }, invitationsResult] = await Promise.all([
    supabase
      .from("guild_members")
      .select("profile_id, role, joined_at", { count: "exact" })
      .eq("guild_id", guild.id)
      .order("joined_at")
      .order("profile_id")
      .range((requestedUsersPage - 1) * PAGE_SIZE, requestedUsersPage * PAGE_SIZE - 1),
    canManage
      ? supabase
        .from("guild_invitations")
        .select("id, token, role, status, expires_at, created_at", { count: "exact" })
        .eq("guild_id", guild.id)
        .order("created_at", { ascending: false })
        .order("id", { ascending: false })
        .range((requestedInvitationsPage - 1) * PAGE_SIZE, requestedInvitationsPage * PAGE_SIZE - 1)
      : Promise.resolve({ data: [] as GuildInvitation[], error: null, count: 0 }),
  ]);

  if (guildMembersError) throw new Error(`Unable to load guild users: ${guildMembersError.message}`);
  if (invitationsResult.error) throw new Error(`Unable to load guild invitations: ${invitationsResult.error.message}`);
  const usersTotal = usersCount ?? 0;
  const invitationsTotal = invitationsResult.count ?? 0;
  const usersPage = Math.min(requestedUsersPage, Math.max(1, Math.ceil(usersTotal / PAGE_SIZE)));
  const invitationsPage = Math.min(requestedInvitationsPage, Math.max(1, Math.ceil(invitationsTotal / PAGE_SIZE)));
  if (usersPage !== requestedUsersPage) {
    redirect(getPageHref("/dashboard/roles", searchParams, usersPage, USERS_PAGE_PARAM));
  }
  if (invitationsPage !== requestedInvitationsPage) {
    redirect(getPageHref("/dashboard/roles", searchParams, invitationsPage, INVITATIONS_PAGE_PARAM));
  }

  const profileIds = (guildMembers ?? []).map((member) => member.profile_id);
  const { data: profiles, error: profilesError } = await (profileIds.length
    ? supabase.from("profiles").select("id, display_name, discord_id").in("id", profileIds)
    : Promise.resolve({ data: [], error: null }));

  if (profilesError) throw new Error(`Unable to load guild user profiles: ${profilesError.message}`);

  const profileById = new Map((profiles ?? []).map((profile) => [profile.id, profile]));
  const users: GuildUser[] = (guildMembers ?? []).map((member) => {
    const profile = profileById.get(member.profile_id);
    return {
      id: member.profile_id,
      displayName: profile?.display_name || profile?.discord_id || `Discord user ${member.profile_id.slice(0, 8)}`,
      role: member.role as GuildAccessRole,
      joinedAt: member.joined_at,
    };
  });

  return (
    <GuildShell guildName={guild.name} timezone={guild.timezone}>
      <main className="page-enter min-h-screen p-4 text-[#edf4ff] sm:p-6">
        <div className="mx-auto max-w-5xl">
          <header className="mb-5">
            <p className="text-lg font-semibold">Guild Roles</p>
            <p className="mt-1 text-sm text-[#91a1bc]">Manage who can administer or view this guild.</p>
          </header>
          <GuildRolesManager
            guildId={guild.id}
            timezone={guild.timezone}
            currentTime={new Date().toISOString()}
            canManage={canManage}
            users={users}
            invitations={invitationsResult.data ?? []}
            searchParams={searchParams}
            usersPage={usersPage}
            invitationsPage={invitationsPage}
            pageSize={PAGE_SIZE}
            usersTotal={usersTotal}
            invitationsTotal={invitationsTotal}
          />
        </div>
      </main>
    </GuildShell>
  );
}
