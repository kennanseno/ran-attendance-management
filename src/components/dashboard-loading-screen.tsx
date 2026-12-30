import { LoaderCircle } from "lucide-react";
import { GuildShell } from "@/components/guild-shell";

type DashboardLoadingScreenProps = {
  title: string;
  layout: "overview" | "list" | "attendance" | "settings";
};

function SkeletonBlock({ className }: { className: string }) {
  return <div className={`loading-skeleton ${className}`} aria-hidden="true" />;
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
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {Array.from({ length: 4 }, (_, index) => (
                  <section key={index} className="app-panel p-4">
                    <SkeletonBlock className="h-3 w-24" />
                    <SkeletonBlock className="mt-5 h-8 w-20" />
                    <SkeletonBlock className="mt-3 h-3 w-32" />
                  </section>
                ))}
              </div>
              <div className="mt-3 grid gap-3 xl:grid-cols-2">
                <section className="app-panel h-60 p-4">
                  <SkeletonBlock className="h-4 w-40" />
                  <SkeletonBlock className="mt-5 h-40 w-full" />
                </section>
                <section className="app-panel h-60 p-4">
                  <SkeletonBlock className="h-4 w-36" />
                  <SkeletonBlock className="mt-5 h-40 w-full" />
                </section>
              </div>
            </>
          )}

          {layout === "list" && (
            <section className="app-panel overflow-hidden p-4 sm:p-5">
              <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                <SkeletonBlock className="h-9 w-56" />
                <SkeletonBlock className="h-9 w-32" />
              </div>
              <div className="space-y-3">
                {Array.from({ length: 7 }, (_, index) => (
                  <div key={index} className="flex items-center gap-3 border-t border-white/[0.05] pt-3">
                    <SkeletonBlock className="size-9 shrink-0 rounded-full" />
                    <div className="min-w-0 flex-1">
                      <SkeletonBlock className={`h-3 ${index % 2 ? "w-2/3" : "w-1/2"}`} />
                      <SkeletonBlock className="mt-2 h-2.5 w-1/3" />
                    </div>
                    <SkeletonBlock className="h-7 w-20" />
                  </div>
                ))}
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
                  {Array.from({ length: 6 }, (_, index) => (
                    <SkeletonBlock key={index} className="h-11 w-full" />
                  ))}
                </div>
              </section>
            </>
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
                  {Array.from({ length: 4 }, (_, index) => (
                    <SkeletonBlock key={index} className="h-20 w-full" />
                  ))}
                </div>
              </section>
            </div>
          )}
        </div>
      </main>
    </GuildShell>
  );
}
