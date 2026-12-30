"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";
import { RefreshCw } from "lucide-react";

export function SnapshotRefreshControl({ asOf, disabled = false }: { asOf: string; disabled?: boolean }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [isPending, startTransition] = useTransition();
  const refresh = () => {
    const params = new URLSearchParams(searchParams.toString());
    params.set("_refresh", Date.now().toString());
    startTransition(() => router.replace(`${pathname}?${params.toString()}`, { scroll: false }));
  };

  return (
    <div className="flex flex-wrap items-center gap-3">
      <p className="text-xs text-[#91a1bc]">As of {asOf}</p>
      <button
        type="button"
        onClick={refresh}
        disabled={isPending || disabled}
        className="inline-flex h-9 items-center gap-2 rounded-md border border-white/[0.12] px-3 text-xs font-medium text-[#c5d3e8] transition hover:bg-white/[0.05] disabled:cursor-wait disabled:opacity-60"
      >
        <RefreshCw size={13} className={isPending ? "animate-spin" : ""} />
        {isPending ? "Refreshing…" : "Refresh"}
      </button>
    </div>
  );
}
