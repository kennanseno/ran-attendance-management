import { GuildShell } from "@/components/guild-shell";

export default function LogsLoading() {
  return (
    <GuildShell>
      <main className="p-4 sm:p-6">
        <div className="mx-auto max-w-6xl animate-pulse">
          <div className="mb-5 h-6 w-56 rounded bg-white/[0.07]" />
          <div className="app-panel h-96 rounded" />
        </div>
      </main>
    </GuildShell>
  );
}
