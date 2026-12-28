"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import {
  CalendarDays,
  LayoutDashboard,
  ListChecks,
  Menu,
  Settings,
  ShieldCheck,
  Swords,
  UserRoundCog,
  Users,
  X,
} from "lucide-react";

export type GuildAccessRole = "owner" | "admin" | "read_only";

const navItems = [
  { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
  { label: "Members", href: "/dashboard/members", icon: Users },
  { label: "Wars", href: "/dashboard/club-wars", icon: Swords },
  { label: "Attendance", href: "/dashboard/attendance", icon: CalendarDays },
  { label: "Roles", href: "/dashboard/roles", icon: UserRoundCog },
  { label: "Logs", href: "/dashboard/logs", icon: ListChecks },
];

export function GuildShell({ children, guildName = "Guild Ledger", timezone = "RAN War Records", dirty = false }: {
  children: ReactNode;
  guildName?: string;
  timezone?: string;
  dirty?: boolean;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pendingHref, setPendingHref] = useState<string | null>(null);

  function requestNavigation(href: string) {
    setOpen(false);
    if (dirty) {
      setPendingHref(href);
      return;
    }
    router.push(href);
  }

  const navigation = (
    <>
      <div className="app-brand">
        <div className="brand-mark"><ShieldCheck size={18} /></div>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-white">{guildName}</p>
          <p className="mt-0.5 truncate text-[10px] uppercase text-[#7f94b2]">{timezone}</p>
        </div>
      </div>

      <nav className="flex-1 space-y-1 px-2 py-3" aria-label="Guild navigation">
        {navItems.map(({ label, href, icon: Icon }) => {
          const active = href === "/dashboard" ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
          return (
            <Link
              key={`${label}-${href}`}
              href={href}
              onClick={(event) => {
                if (dirty) {
                  event.preventDefault();
                  requestNavigation(href);
                }
              }}
              className={`nav-item ${active ? "nav-item-active" : ""}`}
              aria-current={active ? "page" : undefined}
            >
              <Icon size={15} />
              <span>{label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="border-t border-white/[0.07] p-2">
        <Link href="/dashboard/settings" className={`nav-item ${pathname === "/dashboard/settings" ? "nav-item-active" : ""}`} onClick={(event) => { if (dirty) { event.preventDefault(); requestNavigation("/dashboard/settings"); } }}>
          <Settings size={15} />
          <span>Guild Settings</span>
        </Link>
      </div>
    </>
  );

  return (
    <div className="min-h-screen lg:flex">
      <aside className="app-sidebar hidden lg:flex">{navigation}</aside>

      {open && (
        <button
          type="button"
          aria-label="Close navigation"
          className="fixed inset-0 z-40 bg-[#020817]/75 backdrop-blur-sm lg:hidden"
          onClick={() => setOpen(false)}
        />
      )}

      <aside className={`mobile-sidebar lg:hidden ${open ? "mobile-sidebar-open" : ""}`}>
        <div className="flex h-14 items-center justify-end border-b border-white/[0.07] px-3">
          <button type="button" aria-label="Close navigation" className="icon-button" onClick={() => setOpen(false)}><X size={18} /></button>
        </div>
        {navigation}
      </aside>

      {pendingHref && (
        <div className="fixed inset-0 z-[70] grid place-items-center bg-[#020817]/75 px-4 backdrop-blur-sm">
          <div className="app-panel w-full max-w-md p-5" role="dialog" aria-modal="true" aria-labelledby="unsaved-title">
            <h2 id="unsaved-title" className="text-base font-semibold">Unsaved settings</h2>
            <p className="mt-2 text-sm leading-6 text-[#91a1bc]">You have changes that have not been saved. Leave without saving?</p>
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" onClick={() => setPendingHref(null)} className="h-10 rounded-md border border-white/[0.12] px-4 text-sm text-[#b9c6da]">Cancel</button>
              <button type="button" onClick={() => { const href = pendingHref; setPendingHref(null); if (href) router.push(href); }} className="h-10 rounded-md border border-red-400/25 px-4 text-sm text-red-300">Leave without saving</button>
            </div>
          </div>
        </div>
      )}

      <div className="min-w-0 flex-1">
        <header className="app-mobile-header lg:hidden">
          <button type="button" aria-label="Open navigation" className="icon-button" onClick={() => setOpen(true)}><Menu size={19} /></button>
          <div className="flex items-center gap-2"><div className="size-7 rounded border border-sky-400/20 bg-sky-400/10" /><span className="text-sm font-semibold">{guildName}</span></div>
          <div className="size-9" />
        </header>
        {children}
      </div>
    </div>
  );
}
