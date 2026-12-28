import { GuildShell } from "@/components/guild-shell";

export default function AttendanceLoading() {
  return (
    <GuildShell>
      <main className="min-h-screen animate-pulse p-4 sm:p-6">
        <div className="mb-5 h-14 rounded-md border border-white/[0.07] bg-white/[0.025]" />
        <div className="space-y-3">
          <div className="h-32 rounded-md border border-white/[0.07] bg-white/[0.025]" />
          <div className="h-52 rounded-md border border-white/[0.07] bg-white/[0.025]" />
        </div>
      </main>
    </GuildShell>
  );
}
