import { redirect } from "next/navigation";
import { connection } from "next/server";
import { GuildShell } from "@/components/guild-shell";
import { MembersTable } from "@/components/members-table";
import { createClient } from "@/lib/supabase/server";
import { getPageHref, getPageNumber } from "@/lib/pagination";

export const instant = false;

const PAGE_SIZE = 10;

type SearchParams = Record<string, string | string[] | undefined>;
type MemberPageRow = {
  id: string;
  display_name: string;
  status: "active" | "inactive";
  guild_role_id: string | null;
  total_salary_payable: number;
};

function firstValue(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

function isMemberPage(data: unknown): data is { totalCount: number; members: MemberPageRow[] } {
  if (!data || typeof data !== "object") return false;
  const page = data as { totalCount?: unknown; members?: unknown };
  return Number.isInteger(page.totalCount)
    && Array.isArray(page.members)
    && page.members.every((member: unknown) => {
      if (typeof member !== "object" || member === null) return false;
      const row = member as Record<string, unknown>;
      return typeof row.id === "string"
        && typeof row.display_name === "string"
        && (row.status === "active" || row.status === "inactive")
        && (row.guild_role_id === null || typeof row.guild_role_id === "string")
        && typeof row.total_salary_payable === "number";
    });
}

export default async function MembersPage({ searchParams: searchParamsPromise }: {
  searchParams: Promise<SearchParams>;
}) {
  await connection();
  const searchParams = await searchParamsPromise;
  const supabase = await createClient();
  const { data: membership, error: membershipError } = await supabase
    .from("guild_members")
    .select("role, guild:guilds(id, name, timezone)")
    .limit(1)
    .maybeSingle();

  if (membershipError) {
    throw new Error(`Unable to load guild membership: ${membershipError.message}`);
  }
  if (!membership) redirect("/guilds/new");
  const guild = Array.isArray(membership.guild) ? membership.guild[0] : membership.guild;

  const searchName = (firstValue(searchParams.search) ?? "").trim().slice(0, 80);
  const rawRoleFilter = firstValue(searchParams.role) ?? "";
  const roleFilter = rawRoleFilter === "none" || /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(rawRoleFilter)
    ? rawRoleFilter
    : "";
  const rawStatusFilter = firstValue(searchParams.status);
  const statusFilter = rawStatusFilter === "inactive" || rawStatusFilter === "all"
    ? rawStatusFilter
    : "active";
  const rawSalarySort = firstValue(searchParams.sort);
  const salarySort = rawSalarySort === "ascending" || rawSalarySort === "descending"
    ? rawSalarySort
    : null;
  const requestedPage = getPageNumber(searchParams.page);

  const [{ data: memberPage, error: memberPageError }, { data: roles, error: rolesError }] = await Promise.all([
    supabase.rpc("get_member_salary_page", {
      target_guild_id: guild.id,
      search_name: searchName,
      target_role_id: roleFilter && roleFilter !== "none" ? roleFilter : null,
      include_unassigned: roleFilter === "none",
      status_filter: statusFilter,
      salary_sort: salarySort,
      page_number: requestedPage,
      page_size: PAGE_SIZE,
    }),
    supabase
      .from("guild_roles")
      .select("id, name")
      .eq("guild_id", guild.id)
      .is("deleted_at", null)
      .order("name"),
  ]);

  if (memberPageError) {
    throw new Error(`Unable to load members: ${memberPageError.message}`);
  }
  if (rolesError) {
    throw new Error(`Unable to load member roles: ${rolesError.message}`);
  }
  if (!isMemberPage(memberPage)) {
    throw new Error("Unable to load members: the server returned an invalid page.");
  }

  const totalPages = Math.max(1, Math.ceil(memberPage.totalCount / PAGE_SIZE));
  const page = Math.min(requestedPage, totalPages);
  if (page !== requestedPage) {
    redirect(getPageHref("/dashboard/members", searchParams, page));
  }

  const members = memberPage.members.map((member) => ({
    id: member.id,
    display_name: member.display_name,
    status: member.status,
    guild_role_id: member.guild_role_id,
    totalSalaryPayable: member.total_salary_payable,
  }));

  return (
    <GuildShell guildName={guild.name} timezone={guild.timezone}>
      <main className="page-enter min-h-screen p-4 text-[#edf4ff] sm:p-6">
        <div className="mx-auto max-w-6xl">
          <header className="mb-5"><p className="text-lg font-semibold">Members</p><p className="mt-1 text-sm text-[#91a1bc]">Guild roster and assigned roles</p></header>
          <MembersTable
            guildId={guild.id}
            timezone={guild.timezone}
            members={members}
            roles={roles ?? []}
            page={page}
            totalMembers={memberPage.totalCount}
            searchName={searchName}
            roleFilter={roleFilter}
            statusFilter={statusFilter}
            salarySort={salarySort}
            searchParams={searchParams}
            canManage={membership.role !== "read_only"}
          />
        </div>
      </main>
    </GuildShell>
  );
}
