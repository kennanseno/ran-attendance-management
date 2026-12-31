import { ServerPaginationControls } from "@/components/server-pagination-controls";
import type { PaginationSearchParams } from "@/lib/pagination";
import { formatWarDateInTimeZone } from "@/lib/timezone";

const PAGE_SIZE = 10;

type WarSession = {
  id: string;
  war_type: "CW" | "TW";
  status: string;
  war_result: string | null;
  starts_at: string;
  ends_at: string;
  attendance_records: Array<{ status: string }>;
};

export function WarsTable({ sessions, timezone, page, totalSessions, searchParams }: {
  sessions: WarSession[];
  timezone: string;
  page: number;
  totalSessions: number;
  searchParams: PaginationSearchParams;
}) {
  return (
    <section className="app-panel overflow-x-auto">
      <table className="w-full min-w-[720px] border-collapse text-left text-sm">
        <thead className="bg-white/[0.025] text-[#91a1bc]">
          <tr>
            <th title="War type: CW (Club War) or TW (Territory War)." className="px-4 py-3 font-medium">Type</th>
            <th title="Session start date, shown in the guild timezone." className="px-4 py-3 font-medium">Date</th>
            <th title="Session start and end times, shown in the guild timezone." className="px-4 py-3 font-medium">Time</th>
            <th title="Number of members marked present or late for the session." className="px-4 py-3 font-medium">Attended</th>
            <th title="Whether the guild won or lost the session." className="px-4 py-3 font-medium">Result</th>
          </tr>
        </thead>
        <tbody>
          {sessions.map((session) => (
            <tr key={session.id} className="border-t border-white/[0.07]">
              <td className="px-4 py-3 font-semibold">{session.war_type}</td>
              <td className="px-4 py-3 text-[#b9c6da]">{formatWarDateInTimeZone(new Date(session.starts_at), timezone)}</td>
              <td className="px-4 py-3 text-[#b9c6da]">{new Date(session.starts_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", timeZone: timezone })}–{new Date(session.ends_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", timeZone: timezone })}</td>
              <td className="px-4 py-3">{session.attendance_records.filter((record) => record.status === "present" || record.status === "late").length}</td>
              <td className="px-4 py-3 text-[#91a1bc]">{session.war_result ? session.war_result.toUpperCase() : "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {totalSessions === 0 && <p className="p-6 text-sm text-[#91a1bc]">No war sessions recorded yet.</p>}
      <ServerPaginationControls pathname="/dashboard/club-wars" searchParams={searchParams} page={page} pageSize={PAGE_SIZE} totalItems={totalSessions} />
    </section>
  );
}
