import { GuildShell } from "@/components/guild-shell";

export default function DashboardLoading() {
  return (
    <GuildShell>
      <main className="min-h-screen animate-pulse p-4 sm:p-6">
        <div className="mb-5 h-14 rounded-md border border-white/[0.07] bg-white/[0.025]" />
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <div key={index} className="h-28 rounded-md border border-white/[0.07] bg-white/[0.025]" />
          ))}
        </div>
        <div className="mt-3 grid gap-3 xl:grid-cols-2">
          <div className="h-52 rounded-md border border-white/[0.07] bg-white/[0.025]" />
          <div className="h-52 rounded-md border border-white/[0.07] bg-white/[0.025]" />
        </div>
      </main>
    </GuildShell>
  );
}
