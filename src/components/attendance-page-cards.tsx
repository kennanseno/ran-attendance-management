"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { Plus, X } from "lucide-react";
import { AttendanceImportForm, type AttendanceImportFormProps } from "@/components/attendance-import-form";
import { ServerPaginationControls } from "@/components/server-pagination-controls";
import type { PaginationSearchParams } from "@/lib/pagination";
import { formatDateInTimeZone } from "@/lib/timezone";

const PAGE_SIZE = 10;

type AttendancePageCardsProps = Omit<AttendanceImportFormProps, "refreshVersion"> & {
  page: number;
  totalSessions: number;
  searchParams: PaginationSearchParams;
  canManage: boolean;
};

export function AttendancePageCards(props: AttendancePageCardsProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [saveSummary, setSaveSummary] = useState<{ existing_session: boolean; added_count: number; updated_count: number; skipped_count: number } | null>(null);
  const [refreshVersion, setRefreshVersion] = useState(0);

  useEffect(() => {
    function closeImportModal(event: Event) {
      setOpen(false);
      const detail = (event as CustomEvent<{ existing_session: boolean; added_count: number; updated_count: number; skipped_count: number }>).detail;
      setSaveSummary(detail);
      setRefreshVersion((version) => version + 1);
      router.refresh();
    }

    window.addEventListener("attendance-session-saved", closeImportModal);
    return () => window.removeEventListener("attendance-session-saved", closeImportModal);
  }, [router]);

  return (
    <div className="space-y-4">
      {props.canManage && (
        <section className="app-panel p-5 sm:p-6">
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-base font-semibold">New attendance session</p>
              <p className="mt-1 text-sm text-[#91a1bc]">Record a current or previous war roster</p>
            </div>
            <button type="button" onClick={() => setOpen(true)} className="flex h-11 shrink-0 items-center gap-2 rounded-md bg-[#dcecff] px-4 text-sm font-semibold text-[#101d38]"><Plus size={16} />Create record</button>
          </div>
        </section>
      )}

      <section className="app-panel p-5 sm:p-6">
        <div className="mb-4"><p className="text-base font-semibold">Recent Attendance</p><p className="mt-1 text-sm text-[#91a1bc]">Recorded CW and TW sessions</p></div>
        {props.totalSessions > 0 ? (
          <div className="overflow-x-auto rounded-md border border-white/[0.09]">
            <table className="w-full min-w-[700px] border-collapse text-left text-sm">
              <thead className="bg-white/[0.025] text-[#91a1bc]"><tr><th title="War type: CW (Club War) or TW (Territory War)." className="px-3 py-3 font-medium">War</th><th title="The session start date, shown in your local timezone." className="px-3 py-3 font-medium">Date</th><th title="Whether the guild won or lost the session." className="px-3 py-3 font-medium">Result</th><th title="The current session state, such as completed or scheduled." className="px-3 py-3 font-medium">Status</th><th title="Number of members marked present or late for this session." className="px-3 py-3 font-medium">Attended</th><th title="Total salary for members marked present or late, using each member's saved role-based salary for this war." className="px-3 py-3 font-medium">Total salary</th></tr></thead>
              <tbody>{props.sessions.map((session) => { const attendedCount = session.attendance_records.filter((record) => record.status === "present" || record.status === "late").length; const totalSalary = session.attendance_records.reduce((total, record) => record.status === "present" || record.status === "late" ? total + Number(record.salary_snapshot ?? 0) : total, 0); const sessionDate = formatDateInTimeZone(new Date(session.starts_at), props.timezone); return <tr key={session.id} className="border-t border-white/[0.07]"><td className="px-3 py-3 font-medium">{session.war_type}</td><td className="px-3 py-3 text-[#b9c6da]">{sessionDate}</td><td className="px-3 py-3">{session.war_result?.toUpperCase() ?? "—"}</td><td className="px-3 py-3 text-[#91a1bc]">{session.status}</td><td className="px-3 py-3">{attendedCount}</td><td className="px-3 py-3 text-emerald-300">{totalSalary.toLocaleString()}</td></tr>; })}</tbody>
            </table>
          </div>
        ) : <p className="rounded-md border border-dashed border-white/[0.09] p-6 text-sm text-[#91a1bc]">No attendance sessions recorded yet.</p>}
        <ServerPaginationControls pathname="/dashboard/attendance" searchParams={props.searchParams} page={props.page} pageSize={PAGE_SIZE} totalItems={props.totalSessions} />
      </section>

      {saveSummary && (
        <div className="fixed inset-0 z-[80] grid place-items-center bg-[#020817]/75 px-4 backdrop-blur-sm">
          <div className="app-panel w-full max-w-md p-5" role="dialog" aria-modal="true" aria-labelledby="attendance-result-title">
            <h2 id="attendance-result-title" className="text-base font-semibold text-emerald-300">
              {saveSummary.existing_session ? "Existing session updated" : "Attendance session recorded"}
            </h2>
            <p className="mt-2 text-sm leading-5 text-[#91a1bc]">
              Counts are attendance records, not new player names. Existing records keep their saved Gold; changed records only reflect attendance or role updates.
            </p>
            <div className="mt-4 grid grid-cols-3 gap-2">
              <div className="rounded-md border border-white/[0.07] p-3">
                <p title="Attendance records created by this import." className="text-xl font-semibold">{saveSummary.added_count}</p>
                <p title="Attendance records created by this import." className="mt-1 text-xs text-[#91a1bc]">New records</p>
              </div>
              <div className="rounded-md border border-white/[0.07] p-3">
                <p title="Existing attendance records changed because attendance or role differed." className="text-xl font-semibold">{saveSummary.updated_count}</p>
                <p title="Existing records changed because attendance or role differed." className="mt-1 text-xs text-[#91a1bc]">Changed records</p>
              </div>
              <div className="rounded-md border border-white/[0.07] p-3">
                <p title="Existing attendance records that already matched the imported attendance and role." className="text-xl font-semibold">{saveSummary.skipped_count}</p>
                <p title="Existing attendance records that already matched the imported attendance and role." className="mt-1 text-xs text-[#91a1bc]">Unchanged records</p>
              </div>
            </div>
            <div className="mt-5 flex justify-end">
              <button type="button" onClick={() => setSaveSummary(null)} className="h-10 rounded-md bg-[#dcecff] px-5 text-sm font-semibold text-[#101d40]">OK</button>
            </div>
          </div>
        </div>
      )}

      {props.canManage && open && createPortal(
        <div className="fixed inset-0 z-[70] grid place-items-center bg-[#020817]/80 px-4 backdrop-blur-md">
          <div className="app-panel max-h-[92vh] w-full max-w-5xl overflow-y-auto p-5" role="dialog" aria-modal="true" aria-labelledby="attendance-dialog-title">
            <div className="sticky top-[-20px] z-10 mb-5 flex items-start justify-between border-b border-white/[0.08] bg-[#101d38] pb-4">
              <div><h2 id="attendance-dialog-title" className="text-base font-semibold">New attendance session</h2><p className="mt-1 text-sm text-[#91a1bc]">Select a war, resolve names, and confirm the roster</p></div>
              <button type="button" aria-label="Close attendance dialog" onClick={() => setOpen(false)} className="grid size-9 place-items-center rounded-md border border-white/[0.12] text-[#91a1bc]"><X size={16} /></button>
            </div>
            <AttendanceImportForm {...props} refreshVersion={refreshVersion} />
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
}
