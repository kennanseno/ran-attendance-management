import { CalendarDays, CircleDollarSign, ShieldCheck, Swords, Users } from "lucide-react";
import { DiscordSignIn } from "@/components/discord-sign-in";
import { AuthStatus } from "@/components/auth-status";

const features = [
  { title: "War attendance", detail: "Record CW and TW attendance from a pasted roster.", icon: CalendarDays },
  { title: "Role salaries", detail: "Configure free-form gold amounts for each role and war type.", icon: CircleDollarSign },
  { title: "Guild roster", detail: "Keep members, aliases, roles, and Discord access together.", icon: Users },
];

export const instant = false;

export default async function Home({ searchParams }: { searchParams: Promise<{ auth?: string; reason?: string }> }) {
  const params = await searchParams;

  return (
    <main className="min-h-screen overflow-hidden bg-[#071126] text-[#edf4ff]">
      <div className="pt-3"><AuthStatus auth={params.auth} reason={params.reason} /></div>
      <nav className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5">
        <div className="flex items-center gap-3">
          <div className="grid size-9 place-items-center rounded-md border border-sky-300/20 bg-sky-400/10 text-sky-300">
            <Swords size={18} />
          </div>
          <span className="font-semibold">Guild Ledger</span>
        </div>
        <a href="/dashboard" className="rounded-md border border-white/[0.12] px-4 py-2 text-xs text-[#b8c5da] hover:border-sky-400/40 hover:text-white">Open dashboard</a>
      </nav>

      <section className="mx-auto grid min-h-[560px] max-w-6xl items-center gap-10 px-5 py-16 lg:grid-cols-[1.1fr_.9fr]">
        <div>
          <p className="mb-5 text-xs font-semibold uppercase tracking-[0.18em] text-sky-400">RAN guild operations</p>
          <h1 className="max-w-2xl text-4xl font-semibold leading-[1.05] sm:text-6xl">Clear records.<br /><span className="text-[#8ed2e7]">Fair guild payouts.</span></h1>
          <p className="mt-6 max-w-xl text-base leading-7 text-[#9baccc]">Record Club War and Tyranny War attendance, manage your guild roster, and track role-based salary payouts.</p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <DiscordSignIn />
            <a href="#features" className="inline-flex h-11 items-center justify-center rounded-md border border-white/[0.12] px-5 text-sm text-[#bcc9dc] hover:border-white/[0.22]">Explore features</a>
          </div>
        </div>

        <div className="war-board" aria-label="Guild war operations preview">
          <div className="absolute left-5 right-5 top-5 flex items-center justify-between">
            <div><p className="text-sm font-semibold">Guild war operations</p><p className="mt-1 text-[10px] text-[#8190a9]">CW and TW schedules</p></div>
            <span className="rounded border border-sky-400/20 bg-sky-400/10 px-2 py-1 text-[10px] text-sky-300">CW</span>
          </div>
          <div className="war-node war-node-cw"><Swords size={22} /></div>
          <div className="war-node war-node-tw"><ShieldCheck size={22} /></div>
          <div className="war-node war-node-gold"><CircleDollarSign size={22} /></div>
          <div className="absolute bottom-5 left-5 right-5 grid grid-cols-3 gap-2">
            {[["Roster", "Members"], ["War", "CW / TW"], ["Rewards", "Gold"]].map(([label, value]) => (
              <div key={label} className="rounded border border-white/[0.07] bg-[#09162f]/90 p-3"><p className="text-[9px] uppercase text-[#8190a9]">{label}</p><p className="mt-1 text-sm font-semibold">{value}</p></div>
            ))}
          </div>
        </div>
      </section>

      <section id="features" className="border-t border-white/[0.08] bg-[#0a1630]/65">
        <div className="mx-auto max-w-6xl px-5 py-16">
          <p className="text-xs font-semibold uppercase text-[#8190a9]">Built for war officers</p>
          <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {features.map(({ title, detail, icon: Icon }) => (
              <article key={title} className="app-panel p-5">
                <Icon size={17} className="text-sky-400" />
                <h2 className="mt-5 text-sm font-semibold">{title}</h2>
                <p className="mt-2 text-xs leading-5 text-[#91a1bc]">{detail}</p>
              </article>
            ))}
          </div>
        </div>
      </section>
    </main>
  );
}
