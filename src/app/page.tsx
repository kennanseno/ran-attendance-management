import {
  ArrowDown,
  ArrowRight,
  CalendarDays,
  Check,
  CircleDollarSign,
  History,
  ShieldCheck,
  Swords,
  Users,
} from "lucide-react";
import Link from "next/link";
import { connection } from "next/server";
import { DiscordSignIn } from "@/components/discord-sign-in";
import { AuthStatus } from "@/components/auth-status";
import { createClient } from "@/lib/supabase/server";

const features = [
  {
    title: "Start with the roster",
    detail: "Paste a war roster, match names to members, and review attendance before saving.",
    icon: Users,
    number: "01",
  },
  {
    title: "Keep every war clear",
    detail: "Record CW and TW sessions with schedules, results, and an easy-to-check history.",
    icon: CalendarDays,
    number: "02",
  },
  {
    title: "Know what is owed",
    detail: "Track saved attendance earnings and payments without confusing them with current role rates.",
    icon: CircleDollarSign,
    number: "03",
  },
];

export const instant = false;

export default async function Home({ searchParams }: { searchParams: Promise<{ auth?: string; reason?: string }> }) {
  await connection();
  const [params, supabase] = await Promise.all([searchParams, createClient()]);
  const { data: { session }, error: sessionError } = await supabase.auth.getSession();
  let isAuthenticated = false;
  let verificationError: string | undefined;

  if (sessionError) {
    verificationError = "Could not check your sign-in. Please continue with Discord.";
  } else if (session) {
    const { data: { user }, error: userError } = await supabase.auth.getUser();
    if (userError) {
      verificationError = "Your sign-in could not be verified. Please sign in again.";
    } else {
      isAuthenticated = Boolean(user);
    }
  }

  return (
    <main className="min-h-screen overflow-hidden bg-[#071126] text-[#edf4ff]">
      <div className="px-5 pt-3"><AuthStatus auth={params.auth} reason={params.reason} verificationError={verificationError} /></div>
      <nav aria-label="Main navigation" className="mx-auto flex h-[72px] max-w-7xl items-center justify-between border-b border-white/[0.07] px-5">
        <Link href="/" aria-label="Guild Ledger home" className="flex items-center gap-3">
          <span className="grid size-10 place-items-center rounded-md border border-sky-300/20 bg-sky-400/10 text-sky-300">
            <Swords size={19} aria-hidden="true" />
          </span>
          <span>
            <span className="block text-sm font-semibold tracking-wide">Guild Ledger</span>
            <span className="mt-0.5 block text-[10px] text-[#8190a9]">RAN guild operations</span>
          </span>
        </Link>
        {isAuthenticated && (
          <Link href="/dashboard" className="inline-flex h-10 items-center gap-2 rounded-md border border-white/[0.12] px-4 text-xs font-medium text-[#c1cee1] transition hover:border-sky-400/40 hover:text-white">
            Open dashboard <ArrowRight size={14} aria-hidden="true" />
          </Link>
        )}
      </nav>

      <section className="relative mx-auto grid max-w-7xl items-center gap-12 px-5 py-16 sm:py-20 lg:min-h-[590px] lg:grid-cols-[1.02fr_.98fr] lg:gap-16 lg:py-24">
        <div className="relative z-10">
          <p className="mb-6 inline-flex items-center gap-2 rounded-full border border-sky-300/15 bg-sky-300/[0.06] px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-sky-200">
            <ShieldCheck size={13} aria-hidden="true" /> Built for guild officers
          </p>
          <h1 className="max-w-2xl text-4xl font-semibold leading-[1.08] sm:text-6xl xl:text-7xl">
            Every war,<br />
            <span className="text-[#8ed2e7]">accounted for.</span>
          </h1>
          <p className="mt-6 max-w-xl text-base leading-7 text-[#a4b3cc] sm:text-lg sm:leading-8">
            One clear place to record CW and TW attendance, manage your roster, and track earned salary through payment.
          </p>
          <div className="mt-8 flex flex-col items-start gap-4 sm:flex-row sm:items-center">
            {isAuthenticated
              ? <Link href="/dashboard" className="inline-flex h-11 items-center justify-center gap-2 rounded-md bg-[#dcecff] px-5 text-sm font-semibold text-[#101d38] transition hover:bg-white">Go to dashboard <ArrowRight size={15} aria-hidden="true" /></Link>
              : <DiscordSignIn />}
            <a href="#how-it-works" className="inline-flex h-11 items-center gap-2 px-1 text-sm font-medium text-[#c1cee1] transition hover:text-white">
              See how it works <ArrowDown size={15} aria-hidden="true" />
            </a>
          </div>
          <p className="mt-5 text-[11px] text-[#8190a9]">Sign in securely with Discord. No separate password to manage.</p>
        </div>

        <section aria-label="Sample attendance and salary summary" className="relative mx-auto w-full max-w-xl">
          <div aria-hidden="true" className="absolute -inset-8 rounded-full bg-sky-400/[0.06] blur-3xl" />
          <div className="relative overflow-hidden rounded-xl border border-white/[0.11] bg-[#0b1933]/95 shadow-[0_28px_90px_rgba(0,0,0,0.38)]">
            <header className="flex items-center justify-between border-b border-white/[0.08] px-5 py-4 sm:px-6">
              <div>
                <p className="text-sm font-semibold">War record</p>
                <p className="mt-1 text-[11px] text-[#8190a9]">A sample of the attendance workflow</p>
              </div>
              <span className="rounded-full border border-sky-300/20 bg-sky-300/[0.07] px-2.5 py-1 text-[9px] font-semibold uppercase tracking-wider text-sky-200">Sample</span>
            </header>

            <div className="p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="grid size-10 place-items-center rounded-lg border border-sky-300/15 bg-sky-300/[0.07] text-sky-200"><Swords size={18} aria-hidden="true" /></span>
                  <div><p className="text-sm font-semibold">Club War</p><p className="mt-1 text-[11px] text-[#8190a9]">Session attendance</p></div>
                </div>
                <span className="rounded-md border border-emerald-300/20 bg-emerald-300/[0.07] px-2.5 py-1 text-[10px] font-medium text-emerald-200">Win recorded</span>
              </div>

              <div className="mt-6 grid grid-cols-2 gap-3">
                <div className="rounded-lg border border-white/[0.07] bg-white/[0.025] p-4">
                  <p className="text-[10px] uppercase tracking-wider text-[#8190a9]">Attendance</p>
                  <p className="mt-2 text-2xl font-semibold">16 <span className="text-xs font-normal text-[#8190a9]">members</span></p>
                  <p className="mt-2 text-[11px] text-emerald-200"><Check size={12} className="mr-1 inline" aria-hidden="true" /> Reviewed before saving</p>
                </div>
                <div className="rounded-lg border border-amber-200/[0.12] bg-amber-200/[0.035] p-4">
                  <p className="text-[10px] uppercase tracking-wider text-[#a99a79]">Earned this session</p>
                  <p className="mt-2 text-2xl font-semibold text-amber-100">18,400</p>
                  <p className="mt-2 text-[11px] text-[#a99a79]">Gold from saved salary amounts</p>
                </div>
              </div>

              <div className="mt-4 flex gap-3 rounded-lg border border-sky-300/[0.13] bg-sky-300/[0.04] p-4">
                <History size={16} className="mt-0.5 shrink-0 text-sky-200" aria-hidden="true" />
                <p className="text-xs leading-5 text-[#a4b3cc]">
                  Each session keeps its salary snapshot. Later role or rate changes apply to future attendance—not past earnings.
                </p>
              </div>
              <div className="mt-5 flex items-center gap-2 text-[10px] text-[#8190a9]">
                <span className="size-1.5 rounded-full bg-emerald-300" />
                Attendance, earnings, and payment history stay connected
              </div>
            </div>
          </div>
        </section>
      </section>

      <section id="how-it-works" className="scroll-mt-8 border-y border-white/[0.07] bg-[#0a1630]/65">
        <div className="mx-auto max-w-7xl px-5 py-16 sm:py-20">
          <div className="max-w-2xl">
            <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-sky-300">A simpler way to stay in sync</p>
            <h2 className="mt-4 text-3xl font-semibold leading-tight sm:text-4xl">From attendance to payout,<br className="hidden sm:block" /> all in one record.</h2>
            <p className="mt-4 text-sm leading-6 text-[#91a1bc]">Keep the details easy to review for officers and fair for every member.</p>
          </div>

          <div className="mt-9 grid gap-3 md:grid-cols-3">
            {features.map(({ title, detail, icon: Icon, number }) => (
              <article key={title} className="group rounded-lg border border-white/[0.08] bg-[#0c1932]/80 p-5 transition hover:-translate-y-0.5 hover:border-sky-300/20 hover:bg-[#101f3b] sm:p-6">
                <div className="flex items-center justify-between">
                  <span className="grid size-10 place-items-center rounded-lg border border-sky-300/15 bg-sky-300/[0.06] text-sky-200"><Icon size={18} aria-hidden="true" /></span>
                  <span className="text-[10px] font-medium tracking-widest text-[#687995]">{number}</span>
                </div>
                <h3 className="mt-6 text-lg font-semibold">{title}</h3>
                <p className="mt-2 text-sm leading-6 text-[#91a1bc]">{detail}</p>
              </article>
            ))}
          </div>

          <div className="mt-12 flex flex-col justify-between gap-5 rounded-lg border border-sky-300/[0.12] bg-gradient-to-r from-sky-300/[0.06] to-transparent p-5 sm:flex-row sm:items-center sm:p-7">
            <div>
              <p className="text-base font-semibold">Ready to make the next war easier to manage?</p>
              <p className="mt-1.5 text-sm text-[#91a1bc]">Sign in with Discord and keep your guild records together.</p>
            </div>
            {isAuthenticated
              ? <Link href="/dashboard" className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-md bg-[#dcecff] px-5 text-sm font-semibold text-[#101d38] transition hover:bg-white">Go to dashboard <ArrowRight size={15} aria-hidden="true" /></Link>
              : <DiscordSignIn />}
          </div>
        </div>
      </section>

      <footer className="mx-auto flex max-w-7xl flex-col gap-2 px-5 py-6 text-[11px] text-[#687995] sm:flex-row sm:items-center sm:justify-between">
        <span>Guild Ledger · RAN guild attendance and salary tracking</span>
        <a href="/dashboard" className="inline-flex items-center gap-1.5 text-[#91a1bc] transition hover:text-white">Open dashboard <ArrowRight size={12} aria-hidden="true" /></a>
      </footer>
    </main>
  );
}
