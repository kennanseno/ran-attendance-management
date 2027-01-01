"use client";

import { useState } from "react";
import type { FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Copy, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { ServerPaginationControls } from "@/components/server-pagination-controls";
import type { PaginationSearchParams } from "@/lib/pagination";
import { formatDateTimeInTimeZone } from "@/lib/timezone";
import type { GuildAccessRole } from "@/components/guild-shell";
import { useAppNotifications } from "@/components/app-notifications";

export type GuildUser = {
  id: string;
  displayName: string;
  role: GuildAccessRole;
  joinedAt: string;
};

export type GuildInvitation = {
  id: string;
  token: string;
  role: "admin" | "read_only";
  status: "pending" | "accepted" | "expired" | "cancelled";
  expires_at: string;
  created_at: string;
};

export function GuildRolesManager({ guildId, timezone, currentTime, canManage, isOwner, users, invitations, searchParams, usersPage, invitationsPage, pageSize, usersTotal, invitationsTotal }: {
  guildId: string;
  timezone: string;
  currentTime: string;
  canManage: boolean;
  isOwner: boolean;
  users: GuildUser[];
  invitations: GuildInvitation[];
  searchParams: PaginationSearchParams;
  usersPage: number;
  invitationsPage: number;
  pageSize: number;
  usersTotal: number;
  invitationsTotal: number;
}) {
  const router = useRouter();
  const { notify } = useAppNotifications();
  const [inviteRole, setInviteRole] = useState<"admin" | "read_only">("read_only");
  const [createdInviteUrl, setCreatedInviteUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [pendingRoleChange, setPendingRoleChange] = useState<{
    user: GuildUser;
    role: "admin" | "read_only";
  } | null>(null);

  async function createInvitation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canManage) return;

    setBusy(true);
    setCreatedInviteUrl("");

    try {
      const supabase = createClient();
      const { data, error: inviteError } = await supabase.rpc("create_guild_invitation", {
        target_guild_id: guildId,
        invited_role: inviteRole,
      });

      if (inviteError) {
        notify(inviteError.message, "error");
        setBusy(false);
        return;
      }

      const invitation = Array.isArray(data) ? data[0] : null;
      if (!invitation || typeof invitation.invitation_token !== "string") {
        const message = "The invitation was not returned by the server. Refresh the page and check pending invitations.";
        notify(message, "error");
        setBusy(false);
        router.refresh();
        return;
      }

      const inviteUrl = `${window.location.origin}/invite/${encodeURIComponent(invitation.invitation_token)}`;
      setCreatedInviteUrl(inviteUrl);
      notify("Invitation created.");
      router.refresh();
    } catch (inviteError) {
      const message = inviteError instanceof Error ? inviteError.message : "Unable to create the invitation.";
      notify(message, "error");
    }
    setBusy(false);
  }

  async function copyInvitation() {
    await copyInviteUrl(createdInviteUrl);
  }

  async function copyInviteUrl(inviteUrl: string) {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      notify("Invitation link copied.");
    } catch {
      const message = "The invitation link could not be copied. Select and copy the link manually.";
      notify(message, "error");
    }
  }

  async function copyPendingInvitation(token: string) {
    await copyInviteUrl(`${window.location.origin}/invite/${encodeURIComponent(token)}`);
  }

  async function cancelInvitation(invitationId: string) {
    setBusy(true);
    try {
      const supabase = createClient();
      const { error: cancelError } = await supabase.rpc("cancel_guild_invitation", {
        target_invitation_id: invitationId,
      });
      if (cancelError) {
        notify(cancelError.message, "error");
      } else {
        notify("Invitation cancelled.");
        router.refresh();
      }
    } catch (cancelError) {
      const message = cancelError instanceof Error ? cancelError.message : "Unable to cancel the invitation.";
      notify(message, "error");
    }
    setBusy(false);
  }

  async function confirmRoleChange() {
    if (!pendingRoleChange || busy) return;
    const { user, role } = pendingRoleChange;
    if (role === "admin" && (!canManage || user.role !== "read_only")) return;
    if (role === "read_only" && (!isOwner || user.role !== "admin")) return;
    setBusy(true);
    try {
      const supabase = createClient();
      const { error } = role === "admin"
        ? await supabase.rpc("promote_read_only_guild_user", {
          target_guild_id: guildId,
          target_profile_id: user.id,
        })
        : await supabase.rpc("demote_guild_admin", {
          target_guild_id: guildId,
          target_profile_id: user.id,
        });
      if (error) throw new Error(error.message);

      notify(`${user.displayName} is now ${role === "admin" ? "an admin" : "read-only"}.`);
      setPendingRoleChange(null);
      router.refresh();
    } catch (error) {
      notify(
        error instanceof Error ? `Unable to update ${user.displayName}'s access: ${error.message}` : "Unable to update user access.",
        "error",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      {canManage && (
        <section className="app-panel p-5 sm:p-6">
          <h2 className="text-base font-semibold">Invite a user</h2>
          <p className="mt-1 text-sm text-[#91a1bc]">Create a one-time invitation link that expires after seven days. Anyone with the link can accept it.</p>
          <form onSubmit={createInvitation} className="mt-4 flex flex-wrap items-end gap-3">
            <label className="min-w-48 flex-1 text-xs text-[#91a1bc]">Access level
              <select value={inviteRole} onChange={(event) => setInviteRole(event.target.value as "admin" | "read_only")} className="mt-1.5 h-10 w-full rounded-md border border-white/[0.11] bg-[#09142b] px-3 text-sm text-white">
                <option value="admin">Admin — manage the guild</option>
                <option value="read_only">Read-only — view guild data</option>
              </select>
            </label>
            <button type="submit" disabled={busy} className="h-10 rounded-md bg-[#dcecff] px-4 text-sm font-semibold text-[#101d38] disabled:opacity-50">{busy ? "Working…" : "Create invitation"}</button>
          </form>
          {createdInviteUrl && <div className="mt-4 rounded-md border border-white/[0.09] p-3"><p className="text-xs text-[#91a1bc]">Share this link with the invitee:</p><div className="mt-2 flex flex-wrap items-center gap-2"><code className="min-w-0 flex-1 break-all text-xs text-[#b9c6da]">{createdInviteUrl}</code><button type="button" onClick={copyInvitation} className="flex h-9 items-center gap-2 rounded-md border border-white/[0.12] px-3 text-xs"><Copy size={14} />Copy</button></div></div>}
        </section>
      )}

      <section className="app-panel overflow-x-auto">
        <div className="border-b border-white/[0.07] p-4"><h2 className="text-base font-semibold">Guild users</h2><p className="mt-1 text-sm text-[#91a1bc]">Admins can manage guild data. Read-only users can view but cannot make changes.{isOwner && " Only the owner can change an admin back to read-only."}</p></div>
        <table className="w-full min-w-[640px] border-collapse text-left text-sm">
          <thead className="bg-white/[0.025] text-[#91a1bc]"><tr><th className="px-4 py-3 font-medium">User</th><th className="px-4 py-3 font-medium">Access</th><th className="px-4 py-3 font-medium">Joined</th>{canManage && <th className="px-4 py-3 text-right font-medium">Action</th>}</tr></thead>
          <tbody>{users.map((user) => <tr key={user.id} className="border-t border-white/[0.07]"><td className="px-4 py-3 font-medium">{user.displayName}</td><td className="px-4 py-3 text-[#b9c6da]">{user.role === "read_only" ? "Read-only" : user.role === "owner" ? "Owner / main admin" : "Admin"}</td><td className="px-4 py-3 text-[#91a1bc]">{formatDateTimeInTimeZone(new Date(user.joinedAt), timezone)}</td>{canManage && <td className="px-4 py-3 text-right">{user.role === "read_only" ? <button type="button" disabled={busy} onClick={() => setPendingRoleChange({ user, role: "admin" })} className="h-8 rounded-md border border-sky-400/25 px-3 text-xs font-medium text-sky-200 transition hover:bg-sky-400/10 disabled:opacity-50">Make admin</button> : isOwner && user.role === "admin" ? <button type="button" disabled={busy} onClick={() => setPendingRoleChange({ user, role: "read_only" })} className="h-8 rounded-md border border-amber-400/25 px-3 text-xs font-medium text-amber-200 transition hover:bg-amber-400/10 disabled:opacity-50">Make read-only</button> : "—"}</td>}</tr>)}</tbody>
        </table>
        <ServerPaginationControls pathname="/dashboard/roles" searchParams={searchParams} page={usersPage} pageSize={pageSize} totalItems={usersTotal} pageParamName="users_page" />
      </section>

      {canManage && <section className="app-panel overflow-x-auto">
        <div className="border-b border-white/[0.07] p-4"><h2 className="text-base font-semibold">Invitations</h2><p className="mt-1 text-sm text-[#91a1bc]">Pending links can be cancelled at any time.</p></div>
        {invitationsTotal > 0
          ? <>
            <table className="w-full min-w-[640px] border-collapse text-left text-sm">
              <thead className="bg-white/[0.025] text-[#91a1bc]"><tr><th className="px-4 py-3 font-medium">Access</th><th className="px-4 py-3 font-medium">Status</th><th className="px-4 py-3 font-medium">Expires</th><th className="px-4 py-3 text-right font-medium">Action</th></tr></thead>
              <tbody>{invitations.map((invitation) => {
                const isExpired = invitation.status === "pending" && new Date(invitation.expires_at).getTime() <= new Date(currentTime).getTime();
                const displayStatus = isExpired ? "Expired" : invitation.status[0].toUpperCase() + invitation.status.slice(1);
                return <tr key={invitation.id} className="border-t border-white/[0.07]"><td className="px-4 py-3">{invitation.role === "read_only" ? "Read-only" : "Admin"}</td><td className="px-4 py-3 text-[#b9c6da]">{displayStatus}</td><td className="px-4 py-3 text-[#91a1bc]">{formatDateTimeInTimeZone(new Date(invitation.expires_at), timezone)}</td><td className="px-4 py-3 text-right">{invitation.status === "pending" && !isExpired ? <div className="flex justify-end gap-2"><button type="button" onClick={() => copyPendingInvitation(invitation.token)} aria-label="Copy invitation link" className="inline-grid size-9 place-items-center rounded-md border border-white/[0.12] text-[#b9c6da]"><Copy size={14} /></button><button type="button" disabled={busy} onClick={() => cancelInvitation(invitation.id)} aria-label="Cancel invitation" className="inline-grid size-9 place-items-center rounded-md border border-red-400/25 text-red-300 disabled:opacity-50"><X size={15} /></button></div> : "—"}</td></tr>;
              })}</tbody>
            </table>
            <ServerPaginationControls pathname="/dashboard/roles" searchParams={searchParams} page={invitationsPage} pageSize={pageSize} totalItems={invitationsTotal} pageParamName="invitations_page" />
          </>
          : <p className="p-5 text-sm text-[#91a1bc]">No invitations yet.</p>}
      </section>}

      {pendingRoleChange && (
        <div className="fixed inset-0 z-[70] grid place-items-center bg-[#020817]/75 px-4 backdrop-blur-sm">
          <div
            className="app-panel w-full max-w-md p-5"
            role="dialog"
            aria-modal="true"
            aria-labelledby="role-change-title"
            aria-describedby="role-change-description"
          >
            <h2 id="role-change-title" className="text-base font-semibold">Confirm access change</h2>
            <p id="role-change-description" className="mt-2 text-sm text-[#b9c6da]">
              Change <span className="font-semibold text-white">{pendingRoleChange.user.displayName}</span>&apos;s access from{" "}
              <span className="font-semibold">{pendingRoleChange.role === "admin" ? "Read-only" : "Admin"}</span> to{" "}
              <span className="font-semibold">{pendingRoleChange.role === "admin" ? "Admin" : "Read-only"}</span>?
              {pendingRoleChange.role === "admin"
                ? " They will be able to manage this guild."
                : " They will no longer be able to manage this guild."}
            </p>
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => setPendingRoleChange(null)}
                className="h-10 rounded-md border border-white/[0.12] px-4 text-sm text-[#b9c6da] disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={confirmRoleChange}
                className="h-10 rounded-md bg-[#dcecff] px-4 text-sm font-semibold text-[#101d38] disabled:opacity-50"
              >
                {busy ? "Updating…" : "Confirm change"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
