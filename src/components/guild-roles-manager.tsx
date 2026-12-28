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

export function GuildRolesManager({ guildId, timezone, currentTime, canManage, users, invitations, searchParams, usersPage, invitationsPage, pageSize, usersTotal, invitationsTotal }: {
  guildId: string;
  timezone: string;
  currentTime: string;
  canManage: boolean;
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
  const [inviteRole, setInviteRole] = useState<"admin" | "read_only">("read_only");
  const [createdInviteUrl, setCreatedInviteUrl] = useState("");
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function createInvitation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canManage) return;

    setBusy(true);
    setError("");
    setStatus("");
    setCreatedInviteUrl("");

    try {
      const supabase = createClient();
      const { data, error: inviteError } = await supabase.rpc("create_guild_invitation", {
        target_guild_id: guildId,
        invited_role: inviteRole,
      });

      if (inviteError) {
        setError(inviteError.message);
        setBusy(false);
        return;
      }

      const invitation = Array.isArray(data) ? data[0] : null;
      if (!invitation || typeof invitation.invitation_token !== "string") {
        setError("The invitation was not returned by the server. Refresh the page and check pending invitations.");
        setBusy(false);
        router.refresh();
        return;
      }

      const inviteUrl = `${window.location.origin}/invite/${encodeURIComponent(invitation.invitation_token)}`;
      setCreatedInviteUrl(inviteUrl);
      setStatus("Invitation created. Anyone with this link can accept it before it expires.");
      router.refresh();
    } catch (inviteError) {
      setError(inviteError instanceof Error ? inviteError.message : "Unable to create the invitation.");
    }
    setBusy(false);
  }

  async function copyInvitation() {
    await copyInviteUrl(createdInviteUrl);
  }

  async function copyInviteUrl(inviteUrl: string) {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setStatus("Invitation link copied.");
    } catch {
      setError("The invitation link could not be copied. Select and copy the link manually.");
    }
  }

  async function copyPendingInvitation(token: string) {
    await copyInviteUrl(`${window.location.origin}/invite/${encodeURIComponent(token)}`);
  }

  async function cancelInvitation(invitationId: string) {
    setBusy(true);
    setError("");
    setStatus("");
    try {
      const supabase = createClient();
      const { error: cancelError } = await supabase.rpc("cancel_guild_invitation", {
        target_invitation_id: invitationId,
      });
      if (cancelError) {
        setError(cancelError.message);
      } else {
        setStatus("Invitation cancelled.");
        router.refresh();
      }
    } catch (cancelError) {
      setError(cancelError instanceof Error ? cancelError.message : "Unable to cancel the invitation.");
    }
    setBusy(false);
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

      {status && <p className="rounded-md border border-emerald-400/20 bg-emerald-400/[0.05] px-4 py-3 text-sm text-emerald-200" role="status">{status}</p>}
      {error && <p className="rounded-md border border-red-400/20 bg-red-400/[0.05] px-4 py-3 text-sm text-red-200" role="alert">{error}</p>}

      <section className="app-panel overflow-x-auto">
        <div className="border-b border-white/[0.07] p-4"><h2 className="text-base font-semibold">Guild users</h2><p className="mt-1 text-sm text-[#91a1bc]">Admins can manage guild data. Read-only users can view but cannot make changes.</p></div>
        <table className="w-full min-w-[560px] border-collapse text-left text-sm">
          <thead className="bg-white/[0.025] text-[#91a1bc]"><tr><th className="px-4 py-3 font-medium">User</th><th className="px-4 py-3 font-medium">Access</th><th className="px-4 py-3 font-medium">Joined</th></tr></thead>
          <tbody>{users.map((user) => <tr key={user.id} className="border-t border-white/[0.07]"><td className="px-4 py-3 font-medium">{user.displayName}</td><td className="px-4 py-3 text-[#b9c6da]">{user.role === "read_only" ? "Read-only" : user.role === "owner" ? "Owner / main admin" : "Admin"}</td><td className="px-4 py-3 text-[#91a1bc]">{formatDateTimeInTimeZone(new Date(user.joinedAt), timezone)}</td></tr>)}</tbody>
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
    </div>
  );
}
