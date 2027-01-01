"use client";

import { useEffect, useRef, useState } from "react";
import type { ChangeEvent, FormEvent } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ArrowDown, ArrowUp, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { ServerPaginationControls } from "@/components/server-pagination-controls";
import { getPageHref, type PaginationSearchParams } from "@/lib/pagination";
import { formatDateTimeInTimeZone, formatWarDateInTimeZone } from "@/lib/timezone";
import { useAppNotifications } from "@/components/app-notifications";

const PAGE_SIZE = 10;
const HISTORY_LIMIT = 5;

type PaymentHistoryEntry = {
  id: string;
  amount: number;
  createdAt: string;
};

export type MemberRow = {
  id: string;
  display_name: string;
  guild_role_id: string | null;
  status: "active" | "inactive";
  totalSalaryPayable: number;
};

type MemberNameHistoryEntry = {
  id: string;
  original_name: string;
  normalized_name: string;
};

export type RoleOption = { id: string; name: string };

type PaymentHistoryPage = {
  totalPaid: number;
  payments: PaymentHistoryEntry[];
};

type PaymentHistoryRpcPage = {
  totalCount: number;
  totalPaid: number;
  payments: Array<{ id: string; amount: number; created_at: string }>;
};

type AttendanceHistoryEntry = {
  id: string;
  status: "present" | "absent";
  salary_snapshot: number;
  war_type: "CW" | "TW";
  war_result: "win" | "lose" | null;
  starts_at: string;
};

type AttendanceHistoryRpcSession = {
  id: string;
  war_type: "CW" | "TW";
  war_result: "win" | "lose" | null;
  starts_at: string;
  attendance_records: Array<{
    status: AttendanceHistoryEntry["status"];
    salary_snapshot: number;
  }>;
};

function isPaymentHistoryPage(data: unknown): data is PaymentHistoryRpcPage {
  if (!data || typeof data !== "object") return false;
  const page = data as Record<string, unknown>;
  return Number.isInteger(page.totalCount)
    && typeof page.totalPaid === "number"
    && Array.isArray(page.payments)
    && page.payments.every((payment: unknown) =>
      typeof payment === "object"
      && payment !== null
      && typeof (payment as Record<string, unknown>).id === "string"
      && typeof (payment as Record<string, unknown>).amount === "number"
      && typeof (payment as Record<string, unknown>).created_at === "string");
}

function isAttendanceHistory(data: unknown): data is AttendanceHistoryRpcSession[] {
  return Array.isArray(data) && data.every((entry: unknown) => {
    if (!entry || typeof entry !== "object") return false;
    const row = entry as Record<string, unknown>;
    const attendanceRecords = row.attendance_records;
    if (
      typeof row.id !== "string"
      || (row.war_type !== "CW" && row.war_type !== "TW")
      || (row.war_result !== null && row.war_result !== "win" && row.war_result !== "lose")
      || typeof row.starts_at !== "string"
      || !Array.isArray(attendanceRecords)
      || attendanceRecords.length !== 1
      || !attendanceRecords[0]
      || typeof attendanceRecords[0] !== "object"
    ) return false;
    const record = attendanceRecords[0] as Record<string, unknown>;
    return (record.status === "present" || record.status === "absent")
      && typeof record.salary_snapshot === "number"
      && Number.isFinite(record.salary_snapshot);
  });
}

function normalizeMemberName(name: string) {
  return name.trim().replace(/\s+/g, " ").toLowerCase();
}

function MemberNameHistory({ memberId, currentName }: {
  memberId: string;
  currentName: string;
}) {
  const { notify } = useAppNotifications();
  const [result, setResult] = useState<{
    key: string;
    names?: MemberNameHistoryEntry[];
    error?: string;
  } | null>(null);
  const requestKey = `${memberId}:${normalizeMemberName(currentName)}`;

  useEffect(() => {
    let active = true;

    async function loadNameHistory() {
      try {
        const supabase = createClient();
        const { data, error } = await supabase
          .from("member_name_aliases")
          .select("id, original_name, normalized_name")
          .eq("member_id", memberId)
          .order("created_at", { ascending: false })
          .order("id", { ascending: false });

        if (!active) return;
        if (error) throw new Error(error.message);
        if (!Array.isArray(data) || data.some((entry) =>
          typeof entry.id !== "string"
          || typeof entry.original_name !== "string"
          || typeof entry.normalized_name !== "string")) {
          throw new Error("The server returned invalid member name history.");
        }

        const seenNames = new Set([normalizeMemberName(currentName)]);
        const names = data.filter((entry) => {
          const normalizedName = normalizeMemberName(entry.normalized_name);
          if (!normalizedName || seenNames.has(normalizedName)) return false;
          seenNames.add(normalizedName);
          return true;
        });
        setResult({ key: requestKey, names });
      } catch (error) {
        if (active) {
          const message = `Unable to load name history: ${error instanceof Error ? error.message : "Unexpected error"}`;
          setResult({ key: requestKey, error: message });
          notify(message, "error");
        }
      }
    }

    void loadNameHistory();
    return () => {
      active = false;
    };
  }, [memberId, currentName, requestKey, notify]);

  const currentResult = result?.key === requestKey ? result : null;
  const names = currentResult?.names ?? [];

  return (
    <section className="mt-5 border-t border-white/[0.08] pt-4">
      <h3 className="text-sm font-semibold">Name history</h3>
      {currentResult?.error
        ? <p className="mt-2 text-xs text-[#8190a9]">Name history is unavailable.</p>
        : !currentResult
          ? <p className="mt-2 text-xs text-[#8190a9]">Loading old names…</p>
          : names.length > 0
            ? <p className="mt-2 break-words text-sm text-[#b9c6da]">
              {names.map((entry) => entry.original_name).join(", ")}
            </p>
            : <p className="mt-2 text-xs text-[#8190a9]">No old names recorded.</p>}
    </section>
  );
}

function PaymentHistory({ memberId, timezone }: {
  memberId: string;
  timezone: string;
}) {
  const { notify } = useAppNotifications();
  const [result, setResult] = useState<{
    key: string;
    history?: PaymentHistoryPage;
    error?: string;
  } | null>(null);
  const requestKey = memberId;

  useEffect(() => {
    let active = true;

    async function loadHistory() {
      try {
        const supabase = createClient();
        const { data, error: historyError } = await supabase.rpc("get_member_salary_payment_history_page", {
          target_member_id: memberId,
          page_number: 1,
          page_size: HISTORY_LIMIT,
        });

        if (!active) return;
        if (historyError) {
          const message = `Unable to load payment history: ${historyError.message}`;
          setResult({ key: requestKey, error: message });
          notify(message, "error");
        } else if (!isPaymentHistoryPage(data)) {
          const message = "Unable to load payment history: the server returned an invalid page.";
          setResult({ key: requestKey, error: message });
          notify(message, "error");
        } else {
          setResult({
            key: requestKey,
            history: {
              totalPaid: data.totalPaid,
              payments: data.payments.map((payment) => ({
                id: payment.id,
                amount: payment.amount,
                createdAt: payment.created_at,
              })),
            },
          });
        }
      } catch (error) {
        if (active) {
          const message = error instanceof Error ? error.message : "Unexpected error";
          const errorMessage = `Unable to load payment history: ${message}`;
          setResult({ key: requestKey, error: errorMessage });
          notify(errorMessage, "error");
        }
      }
    }

    void loadHistory();
    return () => {
      active = false;
    };
  }, [memberId, requestKey, notify]);

  const currentResult = result?.key === requestKey ? result : null;
  const history = currentResult?.history ?? { totalPaid: 0, payments: [] };

  return (
    <section className="mt-6 border-t border-white/[0.08] pt-4">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-sm font-semibold">Payment history</h3>
        <p className="text-xs text-[#91a1bc]">Total paid: <span className="font-semibold text-emerald-300">{currentResult?.error ? "Unavailable" : `${history.totalPaid.toLocaleString()} gold`}</span></p>
      </div>
      {currentResult?.error
      ? null
      : !currentResult
          ? <p className="mt-3 text-sm text-[#8190a9]">Loading payment history…</p>
          : history.payments.length > 0
        ? <ul className="mt-3 max-h-40 space-y-2 overflow-y-auto">
          {history.payments.map((payment) => (
            <li key={payment.id} className="flex justify-between gap-4 text-sm">
              <time className="text-[#91a1bc]">{formatDateTimeInTimeZone(new Date(payment.createdAt), timezone)}</time>
              <span className="shrink-0 text-[#b9c6da]">{payment.amount.toLocaleString()} gold</span>
            </li>
          ))}
        </ul>
          : <p className="mt-3 text-sm text-[#8190a9]">No payments have been recorded for this member.</p>}
    </section>
  );
}

function AttendanceHistory({ guildId, memberId, timezone }: {
  guildId: string;
  memberId: string;
  timezone: string;
}) {
  const { notify } = useAppNotifications();
  const [result, setResult] = useState<{
    key: string;
    history?: AttendanceHistoryEntry[];
    error?: string;
  } | null>(null);
  const requestKey = `${guildId}:${memberId}`;

  useEffect(() => {
    let active = true;

    async function loadHistory() {
      try {
        const supabase = createClient();
        const { data, error: historyError } = await supabase
          .from("war_sessions")
          .select("id, war_type, war_result, starts_at, attendance_records!inner(status, salary_snapshot)")
          .eq("guild_id", guildId)
          .eq("attendance_records.member_id", memberId)
          .order("starts_at", { ascending: false })
          .order("id", { ascending: false })
          .limit(HISTORY_LIMIT);

        if (!active) return;
        if (historyError) {
          const message = `Unable to load attendance history: ${historyError.message}`;
          setResult({ key: requestKey, error: message });
          notify(message, "error");
        } else if (!isAttendanceHistory(data)) {
          const message = "Unable to load attendance history: the server returned invalid records.";
          setResult({ key: requestKey, error: message });
          notify(message, "error");
        } else {
          setResult({
            key: requestKey,
            history: data.map((session) => {
              const attendance = session.attendance_records[0];
              return {
                id: session.id,
                status: attendance.status,
                salary_snapshot: attendance.salary_snapshot,
                war_type: session.war_type,
                war_result: session.war_result,
                starts_at: session.starts_at,
              };
            }),
          });
        }
      } catch (error) {
        if (active) {
          const message = error instanceof Error ? error.message : "Unexpected error";
          const errorMessage = `Unable to load attendance history: ${message}`;
          setResult({ key: requestKey, error: errorMessage });
          notify(errorMessage, "error");
        }
      }
    }

    void loadHistory();
    return () => {
      active = false;
    };
  }, [guildId, memberId, requestKey, notify]);

  const currentResult = result?.key === requestKey ? result : null;
  const history = currentResult?.history ?? [];

  return (
    <section className="mt-6 border-t border-white/[0.08] pt-4">
      <h3 className="text-sm font-semibold">Attendance history</h3>
      {currentResult?.error
        ? null
        : !currentResult
          ? <p className="mt-3 text-sm text-[#8190a9]">Loading attendance history…</p>
          : history.length > 0
            ? <ul className="mt-3 max-h-40 space-y-2 overflow-y-auto">
              {history.map((session) => (
                <li key={session.id} className="flex flex-wrap justify-between gap-x-4 gap-y-1 text-sm">
                  <span className="text-[#91a1bc]">{session.war_type} · {formatWarDateInTimeZone(new Date(session.starts_at), timezone)}</span>
                  <span className="flex shrink-0 items-center gap-2 text-[#b9c6da]">
                    <span className={`rounded-full border px-2 py-0.5 text-xs font-medium ${
                      session.status === "present"
                        ? "border-emerald-400/30 bg-emerald-400/10 text-emerald-300"
                        : "border-red-400/30 bg-red-400/10 text-red-300"
                    }`}>{session.status[0].toUpperCase() + session.status.slice(1)}</span>
                    <span>{session.salary_snapshot.toLocaleString()} gold{session.war_result ? ` · ${session.war_result === "win" ? "Won" : "Lost"}` : ""}</span>
                  </span>
                </li>
              ))}
            </ul>
            : <p className="mt-3 text-sm text-[#8190a9]">No attendance records have been recorded for this member.</p>}
    </section>
  );
}

export function MembersTable({
  guildId,
  timezone,
  members,
  roles,
  page,
  totalMembers,
  searchName,
  roleFilter,
  statusFilter,
  sort,
  searchParams,
  canManage,
}: {
  guildId: string;
  timezone: string;
  members: MemberRow[];
  roles: RoleOption[];
  page: number;
  totalMembers: number;
  searchName: string;
  roleFilter: string;
  statusFilter: "all" | MemberRow["status"];
  sort: "ascending" | "descending" | "name_ascending" | "name_descending" | null;
  searchParams: PaginationSearchParams;
  canManage: boolean;
}) {
  const { notify } = useAppNotifications();
  const router = useRouter();
  const pathname = usePathname();
  const currentSearchParams = useSearchParams();
  const filtersForm = useRef<HTMLFormElement>(null);
  const searchDebounce = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [selected, setSelected] = useState<MemberRow | null>(null);
  const [displayName, setDisplayName] = useState("");
  const [roleId, setRoleId] = useState("");
  const [status, setStatus] = useState<MemberRow["status"]>("active");
  const [saving, setSaving] = useState(false);
  const [paymentMember, setPaymentMember] = useState<MemberRow | null>(null);
  const [paymentAmount, setPaymentAmount] = useState("");
  const [savingPayment, setSavingPayment] = useState(false);

  function refreshMemberList() {
    const params = new URLSearchParams(currentSearchParams.toString());
    params.set("_refresh", Date.now().toString());
    router.replace(`${pathname}?${params.toString()}`, { scroll: false });
  }

  useEffect(() => () => {
    if (searchDebounce.current) clearTimeout(searchDebounce.current);
  }, []);

  useEffect(() => {
    function syncFiltersFromUrl() {
      if (searchDebounce.current) clearTimeout(searchDebounce.current);
      const form = filtersForm.current;
      if (!form) return;

      const params = new URLSearchParams(window.location.search);
      const searchInput = form.elements.namedItem("search");
      const roleSelect = form.elements.namedItem("role");
      const statusSelect = form.elements.namedItem("status");

      if (searchInput instanceof HTMLInputElement) {
        searchInput.value = (params.get("search") ?? "").slice(0, 80);
      }
      if (roleSelect instanceof HTMLSelectElement) {
        roleSelect.value = params.get("role") ?? "";
      }
      if (statusSelect instanceof HTMLSelectElement) {
        statusSelect.value = params.get("status") ?? "active";
      }
    }

    window.addEventListener("popstate", syncFiltersFromUrl);
    return () => window.removeEventListener("popstate", syncFiltersFromUrl);
  }, []);

  function applyFilters(form: HTMLFormElement, replace: boolean) {
    const formData = new FormData(form);
    const query = new URLSearchParams();
    const search = String(formData.get("search") ?? "").trim();
    const role = String(formData.get("role") ?? "");
    const memberStatus = String(formData.get("status") ?? "active");
    const sort = new URLSearchParams(window.location.search).get("sort")
      ?? String(formData.get("sort") ?? "");

    if (search) query.set("search", search);
    if (role) query.set("role", role);
    query.set("status", memberStatus);
    if (sort) query.set("sort", sort);

    const queryString = query.toString();
    const href = queryString ? `/dashboard/members?${queryString}` : "/dashboard/members";
    if (replace) {
      router.replace(href, { scroll: false });
    } else {
      router.push(href, { scroll: false });
    }
  }

  function handleFilterChange(event: ChangeEvent<HTMLFormElement>) {
    const form = event.currentTarget;
    if (searchDebounce.current) clearTimeout(searchDebounce.current);

    if (event.target instanceof HTMLInputElement) {
      searchDebounce.current = setTimeout(() => applyFilters(form, true), 350);
      return;
    }

    applyFilters(form, false);
  }

  function handleFilterSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (searchDebounce.current) clearTimeout(searchDebounce.current);
    applyFilters(event.currentTarget, false);
  }

  function openMember(member: MemberRow) {
    setSelected(member);
    setDisplayName(member.display_name);
    setRoleId(member.guild_role_id ?? "");
    setStatus(member.status);
  }

  async function saveMember() {
    if (!selected || !canManage) return;
    setSaving(true);

    try {
      const supabase = createClient();
      const { error } = await supabase.rpc("update_member_details", {
        target_guild_id: guildId,
        target_member_id: selected.id,
        target_display_name: displayName,
        target_role_id: roleId || null,
        target_status: status,
      });

      if (error) throw new Error(error.message);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unable to save member changes.";
      notify(message, "error");
      setSaving(false);
      return;
    }

    setSelected(null);
    setSaving(false);
    notify("Member changes saved.");
    refreshMemberList();
  }

  async function savePayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!paymentMember || !canManage) return;

    const amount = Number(paymentAmount);
    if (!Number.isFinite(amount) || amount <= 0 || amount > paymentMember.totalSalaryPayable) {
      notify("Enter an amount greater than zero and no more than the unpaid earned salary.", "error");
      return;
    }

    setSavingPayment(true);
    let remainingAmount: number | null;
    try {
      const supabase = createClient();
      const { data, error } = await supabase.rpc("record_member_salary_payment", {
        target_member_id: paymentMember.id,
        payment_amount: amount,
      });
      if (error) throw new Error(error.message);
      remainingAmount = data;
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unable to record this salary payment.";
      notify(message, "error");
      setSavingPayment(false);
      return;
    }

    const remaining = Number(remainingAmount);
    if (!Number.isFinite(remaining)) {
      const message = "Payment was recorded, but the updated payable total could not be read. Refresh the page to see the balance.";
      notify(message, "error");
      setSavingPayment(false);
      return;
    }

    refreshMemberList();
    setPaymentMember(null);
    setPaymentAmount("");
    setSavingPayment(false);
    notify("Salary payment recorded.");
  }

  return (
    <>
      <section className="app-panel overflow-x-auto">
        <form
          ref={filtersForm}
          action="/dashboard/members"
          onChange={handleFilterChange}
          onSubmit={handleFilterSubmit}
          className="grid gap-3 border-b border-white/[0.07] p-4 sm:grid-cols-3"
        >
          <label className="text-xs text-[#91a1bc]">Search by name<input name="search" type="search" defaultValue={searchName} maxLength={80} placeholder="Enter a member name" className="mt-1.5 h-10 w-full rounded-md border border-white/[0.11] bg-[#09142b] px-3 text-sm text-white placeholder:text-[#687995]" /></label>
          <label className="text-xs text-[#91a1bc]">Filter by role<select name="role" defaultValue={roleFilter} className="mt-1.5 h-10 w-full rounded-md border border-white/[0.11] bg-[#09142b] px-3 text-sm text-white"><option value="">All roles</option><option value="none">No role</option>{roles.map((role) => <option key={role.id} value={role.id}>{role.name}</option>)}</select></label>
          <label className="text-xs text-[#91a1bc]">Filter by status<select name="status" defaultValue={statusFilter} className="mt-1.5 h-10 w-full rounded-md border border-white/[0.11] bg-[#09142b] px-3 text-sm text-white"><option value="all">All statuses</option><option value="active">Active</option><option value="inactive">Inactive</option></select></label>
          {sort && <input type="hidden" name="sort" value={sort} />}
        </form>
        <table className="w-full min-w-[800px] border-collapse text-left text-sm">
          <thead className="bg-white/[0.025] text-[#91a1bc]">
            <tr>
              <th aria-sort={sort === "name_ascending" ? "ascending" : sort === "name_descending" ? "descending" : "none"} className="px-4 py-3 font-medium">
                <a
                  href={getPageHref("/dashboard/members", { ...searchParams, sort: sort === "name_ascending" ? "name_descending" : "name_ascending" }, 1)}
                  title="Sort members by name."
                  className="inline-flex items-center gap-1.5 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300"
                >
                  Name
                  {sort === "name_ascending"
                    ? <ArrowUp size={14} aria-hidden="true" />
                    : <ArrowDown size={14} className={sort === "name_descending" ? "" : "opacity-40"} aria-hidden="true" />}
                </a>
              </th>
              <th title="The role assigned to this member." className="px-4 py-3 font-medium">Role</th>
              <th title="Whether the member is active or inactive." className="px-4 py-3 font-medium">Status</th>
              <th aria-sort={sort === null || sort.startsWith("name_") ? "none" : sort === "ascending" ? "ascending" : "descending"} className="px-4 py-3 text-right font-medium">
                <a
                  href={getPageHref("/dashboard/members", { ...searchParams, sort: sort === "descending" ? "ascending" : "descending" }, 1)}
                  title="Historical attendance earnings minus recorded payments; this is not the member's current role salary."
                  className="inline-flex items-center justify-end gap-1.5 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300"
                >
                  Unpaid earned salary (gold)
                  {sort === "ascending"
                    ? <ArrowUp size={14} aria-hidden="true" />
                    : <ArrowDown size={14} className={sort === "descending" ? "" : "opacity-40"} aria-hidden="true" />}
                </a>
              </th>
              {canManage && <th title="Record a payment toward this member's outstanding earned salary." className="px-4 py-3 text-right font-medium">Action</th>}
            </tr>
          </thead>
          <tbody>
            {members.map((member) => (
              <tr key={member.id} onClick={() => openMember(member)} className="cursor-pointer border-t border-white/[0.07] transition hover:bg-white/[0.035]">
                <td className="px-4 py-3 font-medium">{member.display_name}</td>
                <td className="px-4 py-3 text-[#b9c6da]">{roles.find((role) => role.id === member.guild_role_id)?.name ?? "—"}</td>
                <td className="px-4 py-3 text-[#91a1bc]">{member.status === "active" ? "Active" : "Inactive"}</td>
                <td className="px-4 py-3 text-right text-emerald-300">{member.totalSalaryPayable.toLocaleString()}</td>
                {canManage && <td className="px-4 py-3 text-right" onClick={(event) => event.stopPropagation()}>
                  {member.totalSalaryPayable > 0
                    ? <button type="button" onClick={() => { setPaymentMember(member); setPaymentAmount(""); }} className="h-9 rounded-md border border-emerald-400/25 px-3 text-xs font-medium text-emerald-200 transition hover:bg-emerald-400/10">Record payment</button>
                    : <span className="text-[#687995]">—</span>}
                </td>}
              </tr>
            ))}
          </tbody>
        </table>
        {totalMembers === 0 && <p className="p-6 text-sm text-[#91a1bc]">{searchName || roleFilter || statusFilter !== "active" ? "No members match these search and filter options." : "No guild members yet."}</p>}
        <ServerPaginationControls pathname="/dashboard/members" searchParams={searchParams} page={page} pageSize={PAGE_SIZE} totalItems={totalMembers} />
      </section>

      {selected && (
        <div className="fixed inset-0 z-[70] grid place-items-center bg-[#020817]/75 px-4 backdrop-blur-sm">
          <div className="app-panel max-h-[90vh] w-full max-w-xl overflow-y-auto p-5" role="dialog" aria-modal="true" aria-labelledby="member-modal-title">
            <div className="flex items-start justify-between gap-4 border-b border-white/[0.08] pb-4">
              <div><h2 id="member-modal-title" className="text-base font-semibold">{canManage ? "Edit member" : "Member details"}</h2></div>
              <button type="button" aria-label="Close member dialog" onClick={() => setSelected(null)} className="grid size-9 place-items-center rounded-md border border-white/[0.12] text-[#91a1bc]"><X size={16} /></button>
            </div>

            <div className="mt-5 space-y-4">
              {canManage
                ? <>
                  <label className="block text-sm text-[#91a1bc]">Member name<input required maxLength={80} value={displayName} onChange={(event) => setDisplayName(event.target.value)} className="mt-2 h-11 w-full rounded-md border border-white/[0.11] bg-[#09142b] px-3 text-sm text-white" /></label>
                  <label title="Assign a role that determines this member's salary, or choose No role." className="block text-sm text-[#91a1bc]">Role<select title="Assign a role that determines this member's salary, or choose No role." value={roleId} onChange={(event) => setRoleId(event.target.value)} className="mt-2 h-11 w-full rounded-md border border-white/[0.11] bg-[#09142b] px-3 text-sm text-white"><option value="">No role</option>{roles.map((role) => <option key={role.id} value={role.id}>{role.name}</option>)}</select></label>
                  <label title="Active members are available for attendance. Inactive members are kept for history." className="block text-sm text-[#91a1bc]">Status<select title="Active members are available for attendance. Inactive members are kept for history." value={status} onChange={(event) => setStatus(event.target.value as MemberRow["status"])} className="mt-2 h-11 w-full rounded-md border border-white/[0.11] bg-[#09142b] px-3 text-sm text-white"><option value="active">Active</option><option value="inactive">Inactive</option></select></label>
                </>
                : <div className="space-y-3 text-sm"><p className="text-[#91a1bc]">Role: <span className="text-[#edf4ff]">{roles.find((role) => role.id === selected.guild_role_id)?.name ?? "—"}</span></p><p className="text-[#91a1bc]">Status: <span className="text-[#edf4ff]">{selected.status === "active" ? "Active" : "Inactive"}</span></p><p className="text-[#91a1bc]">Unpaid earned salary: <span className="text-emerald-300">{selected.totalSalaryPayable.toLocaleString()} gold</span></p><p className="text-xs text-[#8190a9]">Based on saved attendance salary amounts minus recorded payments, not the current role rate.</p></div>}
            </div>

            <MemberNameHistory memberId={selected.id} currentName={selected.display_name} />
            <PaymentHistory memberId={selected.id} timezone={timezone} />
            <AttendanceHistory guildId={guildId} memberId={selected.id} timezone={timezone} />
            <div className="mt-6 flex justify-end gap-2"><button type="button" onClick={() => setSelected(null)} className="h-10 rounded-md border border-white/[0.12] px-4 text-sm text-[#b9c6da]">{canManage ? "Cancel" : "Close"}</button>{canManage && <button type="button" onClick={saveMember} disabled={saving} className="h-10 rounded-md bg-[#dcecff] px-4 text-sm font-semibold text-[#101d38] disabled:opacity-50">{saving ? "Saving..." : "Save"}</button>}</div>
          </div>
        </div>
      )}

      {canManage && paymentMember && (
        <div className="fixed inset-0 z-[70] grid place-items-center bg-[#020817]/75 px-4 backdrop-blur-sm">
          <div className="app-panel max-h-[90vh] w-full max-w-md overflow-y-auto p-5" role="dialog" aria-modal="true" aria-labelledby="payment-modal-title">
            <div className="flex items-start justify-between gap-4 border-b border-white/[0.08] pb-4">
              <div><h2 id="payment-modal-title" className="text-base font-semibold">Record salary payment</h2><p className="mt-1 text-sm text-[#91a1bc]">{paymentMember.display_name}</p></div>
              <button type="button" aria-label="Close payment dialog" onClick={() => setPaymentMember(null)} className="grid size-9 place-items-center rounded-md border border-white/[0.12] text-[#91a1bc]"><X size={16} /></button>
            </div>

            <form onSubmit={savePayment}>
              <div className="mt-5 space-y-4">
                <p className="text-sm text-[#b9c6da]">Unpaid earned salary: <span className="font-semibold text-emerald-300">{paymentMember.totalSalaryPayable.toLocaleString()} gold</span></p>
                <p className="text-xs text-[#8190a9]">Calculated from saved attendance salary amounts minus recorded payments. Later role or salary changes do not change past earnings.</p>
                <label title="Enter how much you paid this member. It cannot exceed their remaining earned salary." className="block text-sm text-[#91a1bc]">Amount paid (gold)<input autoFocus required type="number" min="0.01" step="any" max={paymentMember.totalSalaryPayable} value={paymentAmount} onChange={(event) => setPaymentAmount(event.target.value)} className="mt-2 h-11 w-full rounded-md border border-white/[0.11] bg-[#09142b] px-3 text-sm text-white" /></label>
              </div>
              <PaymentHistory memberId={paymentMember.id} timezone={timezone} />
              <div className="mt-6 flex justify-end gap-2"><button type="button" onClick={() => setPaymentMember(null)} className="h-10 rounded-md border border-white/[0.12] px-4 text-sm text-[#b9c6da]">Cancel</button><button type="submit" disabled={savingPayment} className="h-10 rounded-md bg-[#dcecff] px-4 text-sm font-semibold text-[#101d38] disabled:opacity-50">{savingPayment ? "Saving..." : "Save payment"}</button></div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
