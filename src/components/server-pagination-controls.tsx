import Link from "next/link";
import { getPageHref, type PaginationSearchParams } from "@/lib/pagination";

type ServerPaginationControlsProps = {
  pathname: string;
  searchParams: PaginationSearchParams;
  page: number;
  pageSize: number;
  totalItems: number;
  pageParamName?: string;
};

export function ServerPaginationControls({
  pathname,
  searchParams,
  page,
  pageSize,
  totalItems,
  pageParamName = "page",
}: ServerPaginationControlsProps) {
  const totalPages = Math.ceil(totalItems / pageSize);
  if (totalPages <= 1) return null;

  const firstItem = (page - 1) * pageSize + 1;
  const lastItem = Math.min(page * pageSize, totalItems);

  return (
    <nav aria-label="List pagination" className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.07] px-4 py-3 text-xs text-[#91a1bc]">
      <p>Showing {firstItem}–{lastItem} of {totalItems}</p>
      <div className="flex items-center gap-2">
        <Link
          href={getPageHref(pathname, searchParams, page - 1, pageParamName)}
          aria-disabled={page === 1}
          tabIndex={page === 1 ? -1 : undefined}
          className={`grid h-8 place-items-center rounded-md border border-white/[0.12] px-3 ${page === 1 ? "pointer-events-none opacity-40" : ""}`}
        >
          Previous
        </Link>
        <span aria-live="polite">Page {page} of {totalPages}</span>
        <Link
          href={getPageHref(pathname, searchParams, page + 1, pageParamName)}
          aria-disabled={page === totalPages}
          tabIndex={page === totalPages ? -1 : undefined}
          className={`grid h-8 place-items-center rounded-md border border-white/[0.12] px-3 ${page === totalPages ? "pointer-events-none opacity-40" : ""}`}
        >
          Next
        </Link>
      </div>
    </nav>
  );
}
