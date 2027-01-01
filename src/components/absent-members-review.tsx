"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { AlertTriangle, X } from "lucide-react";
import { useAppNotifications } from "@/components/app-notifications";
import { createClient } from "@/lib/supabase/client";
import { formatWarDateInTimeZone } from "@/lib/timezone";

type InactiveCandidate = {
  id: string;
  display_name: string;
  last_absent_at: string;
};

type UpdatedMember = {
  id: string;
  display_name: string;
};

function isCandidateList(value: unknown): value is InactiveCandidate[] {
  return Array.isArray(value) && value.every((item: unknown) => {
    if (!item || typeof item !== "object") return false;
    const candidate = item as Record<string, unknown>;
    return typeof candidate.id === "string"
      && typeof candidate.display_name === "string"
      && typeof candidate.last_absent_at === "string"
      && !Number.isNaN(new Date(candidate.last_absent_at).getTime());
  });
}

function isUpdatedMemberList(value: unknown): value is UpdatedMember[] {
  return Array.isArray(value) && value.every((item: unknown) => {
    if (!item || typeof item !== "object") return false;
    const member = item as Record<string, unknown>;
    return typeof member.id === "string" && typeof member.display_name === "string";
  });
}

export function AbsentMembersReview({ guildId, timezone }: {
  guildId: string;
  timezone: string;
}) {
  const { notify } = useAppNotifications();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [candidates, setCandidates] = useState<InactiveCandidate[] | null>(null);
  const [candidateLoadError, setCandidateLoadError] = useState<string | null>(null);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isUpdating, setIsUpdating] = useState(false);

  async function reloadCandidates() {
    setCandidates(null);
    setCandidateLoadError(null);

    try {
      const supabase = createClient();
      const { data, error } = await supabase.rpc("get_absent_members_for_review", {
        target_guild_id: guildId,
      });

      if (error) throw new Error(error.message);
      if (!isCandidateList(data)) {
        throw new Error("The server returned invalid inactive-member candidates.");
      }
      setCandidates(data);
    } catch (error) {
      const message = `Unable to check for inactive-member candidates: ${error instanceof Error ? error.message : "Unexpected error"}`;
      setCandidateLoadError(message);
      notify(message, "error");
    }
  }

  useEffect(() => {
    let active = true;

    async function loadCandidates() {
      try {
        const supabase = createClient();
        const { data, error } = await supabase.rpc("get_absent_members_for_review", {
          target_guild_id: guildId,
        });

        if (!active) return;
        if (error) throw new Error(error.message);
        if (!isCandidateList(data)) {
          throw new Error("The server returned invalid inactive-member candidates.");
        }
        setCandidateLoadError(null);
        setCandidates(data);
      } catch (error) {
        if (active) {
          const message = `Unable to check for inactive-member candidates: ${error instanceof Error ? error.message : "Unexpected error"}`;
          setCandidateLoadError(message);
          notify(message, "error");
        }
      }
    }

    void loadCandidates();
    return () => {
      active = false;
    };
  }, [guildId, notify]);

  async function confirmInactiveMembers() {
    if (!candidates?.length || isUpdating) return;
    setIsUpdating(true);

    try {
      const supabase = createClient();
      const { data, error } = await supabase.rpc("mark_absent_members_inactive", {
        target_guild_id: guildId,
        target_member_ids: candidates.map(({ id }) => id),
      });
      if (error) throw new Error(error.message);
      if (!isUpdatedMemberList(data)) {
        throw new Error("The server returned an invalid member update response.");
      }

      if (data.length === 0) {
        notify("No members were changed because they no longer meet the absence criteria.", "error");
        setIsDialogOpen(false);
        await reloadCandidates();
        return;
      }

      setIsDialogOpen(false);
      notify(`Marked ${data.length} ${data.length === 1 ? "member" : "members"} inactive.`);
      await reloadCandidates();

      const params = new URLSearchParams(searchParams.toString());
      params.set("_refresh", Date.now().toString());
      router.replace(`${pathname}?${params.toString()}`, { scroll: false });
    } catch (error) {
      notify(
        `Unable to mark members inactive: ${error instanceof Error ? error.message : "Unexpected error"}`,
        "error",
      );
    } finally {
      setIsUpdating(false);
    }
  }

  if (candidateLoadError) {
    return (
      <article className="app-panel flex flex-wrap items-center justify-between gap-4 border border-amber-400/20 p-4">
        <p className="text-sm text-[#b9c6da]">{candidateLoadError}</p>
        <button
          type="button"
          onClick={reloadCandidates}
          className="h-9 rounded-md border border-amber-400/30 px-3 text-xs font-medium text-amber-200 transition hover:bg-amber-400/10"
        >
          Retry
        </button>
      </article>
    );
  }

  if (!candidates?.length) return null;

  return (
    <>
      <article className="app-panel flex flex-wrap items-center justify-between gap-4 border border-amber-400/20 p-4">
        <div className="flex items-start gap-3">
          <AlertTriangle size={18} className="mt-0.5 shrink-0 text-amber-300" aria-hidden="true" />
          <div>
            <h2 className="text-sm font-semibold">Members absent for 2+ weeks</h2>
            <p className="mt-1 text-xs text-[#91a1bc]">
              {candidates.length} active {candidates.length === 1 ? "member has" : "members have"} an absent record as their latest completed war attendance, at least 14 days ago.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setIsDialogOpen(true)}
          className="h-9 rounded-md border border-amber-400/30 px-3 text-xs font-medium text-amber-200 transition hover:bg-amber-400/10"
        >
          Review members
        </button>
      </article>

      {isDialogOpen && (
        <div className="fixed inset-0 z-[70] grid place-items-center bg-[#020817]/75 px-4 backdrop-blur-sm">
          <div
            className="app-panel max-h-[85vh] w-full max-w-lg overflow-y-auto p-5"
            role="dialog"
            aria-modal="true"
            aria-labelledby="absent-members-title"
          >
            <div className="flex items-start justify-between gap-4 border-b border-white/[0.08] pb-4">
              <div>
                <h2 id="absent-members-title" className="text-base font-semibold">Review inactive-member candidates</h2>
                <p className="mt-1 text-sm text-[#91a1bc]">
                  Confirming will change the status of each listed member to inactive.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close candidate review"
                onClick={() => setIsDialogOpen(false)}
                className="grid size-9 shrink-0 place-items-center rounded-md border border-white/[0.12] text-[#91a1bc]"
              >
                <X size={16} />
              </button>
            </div>

            <ul className="mt-4 divide-y divide-white/[0.07]">
              {candidates.map((candidate) => (
                <li key={candidate.id} className="flex flex-wrap justify-between gap-2 py-3 text-sm">
                  <span className="font-medium">{candidate.display_name}</span>
                  <span className="text-xs text-[#91a1bc]">
                    Last attendance: Absent · {formatWarDateInTimeZone(new Date(candidate.last_absent_at), timezone)}
                  </span>
                </li>
              ))}
            </ul>

            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsDialogOpen(false)}
                disabled={isUpdating}
                className="h-10 rounded-md border border-white/[0.12] px-4 text-sm text-[#b9c6da] disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmInactiveMembers}
                disabled={isUpdating}
                className="h-10 rounded-md bg-amber-300 px-4 text-sm font-semibold text-[#101d38] disabled:opacity-50"
              >
                {isUpdating ? "Updating…" : "Confirm and mark inactive"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
