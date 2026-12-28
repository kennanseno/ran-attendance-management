import { GuildShell } from "@/components/guild-shell";

export default function ClubWarsLoading() {
  return (
    <GuildShell>
      <main className="min-h-screen animate-pulse p-4 sm:p-6">
        <div className="mb-5 h-14 rounded-md border border-white/[0.07] bg-white/[0.025]" />
        <div className="h-72 rounded-md border border-white/[0.07] bg-white/[0.025]" />
      </main>
    </GuildShell>
  );
}
