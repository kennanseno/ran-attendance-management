import { LoaderCircle } from "lucide-react";
import { GuildShell } from "@/components/guild-shell";

type DashboardLoadingScreenProps = {
  title: string;
  layout: "overview" | "members" | "wars" | "attendance" | "roles" | "logs" | "settings";
};

function SkeletonBlock({ className }: { className: string }) {
  return <div className={`loading-skeleton ${className}`} aria-hidden="true" />;
}

function SkeletonRows({ count, columns = 4 }: { count: number; columns?: number }) {
  return (
    <div className="divide-y divide-white/[0.05]">
      {Array.from({ length: count }, (_, row) => (
        <div key={row} className="flex items-center gap-4 px-4 py-4">
          {Array.from({ length: columns }, (_, column) => (
            <SkeletonBlock
              key={column}
              className={`h-3 ${column === columns - 1 ? "ml-auto w-16" : column === 0 ? "w-1/3" : "w-1/5"}`}
            />
          ))}
        </div>
      ))}
    </div>
  );
}

export function DashboardLoadingScreen({ title, layout }: DashboardLoadingScreenProps) {
  return (
    <GuildShell>
      <main
        className="min-h-screen p-4 text-[#edf4ff] sm:p-6"
        aria-busy="true"
        aria-label={`Loading ${title}`}
      >
        <div className="mx-auto max-w-6xl">
          <div className="mb-6 flex items-center justify-between gap-4">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-sky-300">Guild Ledger</p>
              <h1 className="mt-1 text-xl font-semibold">{title}</h1>
              <p className="mt-1 text-xs text-[#8190a9]">Gathering the latest guild records…</p>
            </div>
            <div className="flex items-center gap-2 rounded-full border border-sky-300/15 bg-sky-300/[0.06] px-3 py-2 text-xs text-sky-200" role="status">
              <LoaderCircle size={14} className="animate-spin" />
              Loading
            </div>
          </div>

          {layout === "overview" && (
            <>
              <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
                {Array.from({ length: 4 }, (_, index) => (
                  <section key={index} className="app-panel min-h-28 p-4">
                    <SkeletonBlock className="h-3 w-24" />
                    <SkeletonBlock className="mt-5 h-8 w-20" />
                    <SkeletonBlock className="mt-3 h-3 w-32" />
                  </section>
                ))}
              </div>
              <div className="mt-3 grid gap-3 xl:grid-cols-3">
                {Array.from({ length: 3 }, (_, index) => (
                  <section key={index} className="app-panel min-h-40 p-4">
                    <SkeletonBlock className="h-4 w-40" />
                    <SkeletonBlock className="mt-5 h-8 w-20" />
                    <SkeletonBlock className="mt-3 h-3 w-36" />
                    <SkeletonBlock className="mt-3 h-3 w-44" />
                  </section>
                ))}
              </div>
              <div className="mt-3 grid gap-3 xl:grid-cols-2">
                {Array.from({ length: 2 }, (_, index) => (
                  <section key={index} className="app-panel min-h-52 p-4">
                    <SkeletonBlock className="h-4 w-36" />
                    <div className="mt-5 space-y-3">
                      {Array.from({ length: 3 }, (_, row) => <SkeletonBlock key={row} className="h-8 w-full" />)}
                    </div>
                  </section>
                ))}
              </div>
            </>
          )}

          {layout === "members" && (
            <section className="app-panel overflow-hidden p-4 sm:p-5">
              <div className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {Array.from({ length: 4 }, (_, index) => <SkeletonBlock key={index} className="h-[58px] w-full" />)}
              </div>
              <div className="overflow-hidden rounded-md border border-white/[0.07]">
                <div className="grid grid-cols-4 gap-4 border-b border-white/[0.07] bg-white/[0.025] px-4 py-3">
                  {["w-1/3", "w-1/2", "w-1/3", "w-1/4"].map((width, index) => <SkeletonBlock key={index} className={`h-3 ${width}`} />)}
                </div>
                <SkeletonRows count={7} />
                <div className="flex justify-end border-t border-white/[0.07] p-3">
                  <SkeletonBlock className="h-8 w-36" />
                </div>
              </div>
            </section>
          )}

          {layout === "wars" && (
            <section className="app-panel overflow-hidden">
              <div className="flex justify-end border-b border-white/[0.07] p-4">
                <SkeletonBlock className="h-8 w-36" />
              </div>
              <div className="overflow-x-auto">
                <div className="min-w-[720px]">
                  <div className="grid grid-cols-5 gap-5 border-b border-white/[0.07] bg-white/[0.025] px-4 py-3">
                    {["w-1/2", "w-2/3", "w-1/2", "w-1/2", "w-1/3"].map((width, index) => <SkeletonBlock key={index} className={`h-3 ${width}`} />)}
                  </div>
                  <SkeletonRows count={8} columns={5} />
                </div>
              </div>
            </section>
          )}

          {layout === "attendance" && (
            <>
              <section className="app-panel mb-3 p-4">
                <SkeletonBlock className="h-4 w-32" />
                <div className="mt-4 grid gap-3 sm:grid-cols-3">
                  <SkeletonBlock className="h-10" />
                  <SkeletonBlock className="h-10" />
                  <SkeletonBlock className="h-10" />
                </div>
              </section>
              <section className="app-panel p-4">
                <SkeletonBlock className="h-4 w-44" />
                <div className="mt-5 space-y-3">
                  {Array.from({ length: 6 }, (_, index) => <SkeletonBlock key={index} className="h-11 w-full" />)}
                </div>
              </section>
            </>
          )}

          {layout === "roles" && (
            <div className="space-y-3">
              <section className="app-panel overflow-hidden">
                <SkeletonBlock className="m-4 h-4 w-32" />
                <SkeletonRows count={4} />
              </section>
              <section className="app-panel overflow-hidden">
                <SkeletonBlock className="m-4 h-4 w-40" />
                <SkeletonRows count={3} />
              </section>
            </div>
          )}

          {layout === "logs" && (
            <section className="app-panel overflow-hidden">
              <div className="overflow-x-auto">
                <div className="min-w-[640px]">
                  <div className="grid grid-cols-4 gap-5 border-b border-white/[0.07] bg-white/[0.025] px-4 py-3">
                    {["w-1/2", "w-2/3", "w-1/2", "w-1/3"].map((width, index) => <SkeletonBlock key={index} className={`h-3 ${width}`} />)}
                  </div>
                  <SkeletonRows count={8} />
                </div>
              </div>
              <div className="flex justify-end border-t border-white/[0.07] p-3">
                <SkeletonBlock className="h-8 w-36" />
              </div>
            </section>
          )}

          {layout === "settings" && (
            <div className="space-y-3">
              <section className="app-panel p-4">
                <SkeletonBlock className="h-4 w-36" />
                <SkeletonBlock className="mt-4 h-10 w-full" />
                <SkeletonBlock className="mt-3 h-10 w-full" />
              </section>
              <section className="app-panel p-4">
                <SkeletonBlock className="h-4 w-44" />
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  {Array.from({ length: 4 }, (_, index) => <SkeletonBlock key={index} className="h-20 w-full" />)}
                </div>
              </section>
            </div>
          )}
        </div>
      </main>
    </GuildShell>
  );
}
