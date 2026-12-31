import { ServerPaginationControls } from "@/components/server-pagination-controls";
import type { PaginationSearchParams } from "@/lib/pagination";
import { formatWarCalendarDate } from "@/lib/timezone";

const PAGE_SIZE = 10;
const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

type WarSchedule = {
  id: string;
  war_type: "CW" | "TW";
  day_of_week: number;
  start_time: string;
  end_time: string;
  nextDate: string;
};

export function UpcomingWarList({ schedules, page, totalSchedules, searchParams }: {
  schedules: WarSchedule[];
  page: number;
  totalSchedules: number;
  searchParams: PaginationSearchParams;
}) {
  if (totalSchedules === 0) {
    return (
      <div className="mt-5 grid min-h-28 place-items-center rounded border border-dashed border-white/[0.09] text-center">
        <p className="text-xs text-[#8190a9]">No war schedules configured</p>
      </div>
    );
  }

  return (
    <>
      <div className="mt-5 space-y-2">
        {schedules.map((schedule) => (
          <div key={schedule.id} className="flex items-center justify-between rounded border border-white/[0.07] bg-white/[0.025] p-3 text-xs">
            <span>{schedule.war_type} · {DAY_NAMES[schedule.day_of_week]} · {formatWarCalendarDate(schedule.nextDate)}</span>
            <span className="text-[#aebbd0]">{schedule.start_time}–{schedule.end_time}</span>
          </div>
        ))}
      </div>
      <ServerPaginationControls pathname="/dashboard" searchParams={searchParams} page={page} pageSize={PAGE_SIZE} totalItems={totalSchedules} />
    </>
  );
}
