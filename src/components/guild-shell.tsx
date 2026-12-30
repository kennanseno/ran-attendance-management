"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, useTransition, type ReactNode } from "react";
import {
  CalendarDays,
  LayoutDashboard,
  ListChecks,
  LoaderCircle,
  Menu,
  Settings,
  ShieldCheck,
  Swords,
  UserRoundCog,
  Users,
  X,
} from "lucide-react";
import type { AvailableGuild } from "@/lib/guild-context";

export type GuildAccessRole = "owner" | "admin" | "read_only";

const navItems = [
  { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
  { label: "Members", href: "/dashboard/members", icon: Users },
  { label: "Wars", href: "/dashboard/club-wars", icon: Swords },
  { label: "Attendance", href: "/dashboard/attendance", icon: CalendarDays },
  { label: "Roles", href: "/dashboard/roles", icon: UserRoundCog },
  { label: "Logs", href: "/dashboard/logs", icon: ListChecks },
];

export function GuildShell({ children, guildName = "Guild Ledger", timezone = "RAN War Records", dirty = false, guilds = [], activeGuildId }: {
  children: ReactNode;
  guildName?: string;
  timezone?: string;
  dirty?: boolean;
  guilds?: AvailableGuild[];
  activeGuildId?: string;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [open, setOpen] = useState(false);
  const [pendingHref, setPendingHref] = useState<string | null>(null);
  const [pendingGuildId, setPendingGuildId] = useState<string | null>(null);
  const [switchError, setSwitchError] = useState("");
  const [switchingGuild, setSwitchingGuild] = useState(false);
  const [navigationTarget, setNavigationTarget] = useState<{ href: string; label: string } | null>(null);
  const navigationLabel = navigationTarget
    && (navigationTarget.href !== pathname || isPending)
    ? navigationTarget.label
    : "";

  function navigate(href: string, label: string) {
    setNavigationTarget({ href, label: `Loading ${label}` });
    startTransition(() => router.push(href));
  }

  async function switchGuild(guildId: string) {
    setSwitchError("");
    setSwitchingGuild(true);
    try {
      const response = await fetch("/api/guild-selection", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ guildId }),
      });
      const result = await response.json();
      if (!response.ok) {
        setSwitchError(typeof result.error === "string" ? result.error : "Unable to switch guild.");
        setSwitchingGuild(false);
        return;
      }
      setPendingGuildId(null);
      setOpen(false);
      const guildName = guilds.find((guild) => guild.id === guildId)?.name ?? "guild";
      setNavigationTarget({ href: "/dashboard", label: `Switching to ${guildName}` });
      startTransition(() => {
        router.push("/dashboard");
        router.refresh();
      });
    } catch {
      setSwitchError("Unable to switch guild. Check your connection and try again.");
    }
    setSwitchingGuild(false);
  }

  function requestNavigation(href: string, label: string) {
    setOpen(false);
    if (dirty) {
      setPendingHref(href);
      return;
    }
    navigate(href, label);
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

      {guilds.length > 1 && (
        <div className="px-3 pt-3">
          <label className="block text-[10px] font-semibold uppercase tracking-wide text-[#7f94b2]">
            Switch guild
            <select
              value={activeGuildId ?? ""}
              disabled={switchingGuild}
              onChange={(event) => {
                const guildId = event.target.value;
                if (!guildId || guildId === activeGuildId) return;
                if (dirty) setPendingGuildId(guildId);
                else void switchGuild(guildId);
              }}
              className="mt-1.5 h-10 w-full rounded-md border border-white/[0.11] bg-[#09142b] px-2 text-sm text-white disabled:opacity-60"
            >
              {guilds.map((guild) => <option key={guild.id} value={guild.id}>{guild.name}</option>)}
            </select>
          </label>
          {switchError && <p className="mt-2 text-xs text-red-300" role="alert">{switchError}</p>}
        </div>
      )}

      <nav className="flex-1 space-y-1 px-2 py-3" aria-label="Guild navigation">
        {navItems.map(({ label, href, icon: Icon }) => {
          const active = href === "/dashboard" ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
          return (
            <Link
              key={`${label}-${href}`}
              href={href}
              prefetch={["/dashboard", "/dashboard/club-wars", "/dashboard/logs"].includes(href) ? true : undefined}
              onNavigate={() => {
                if (href !== pathname) {
                  setOpen(false);
                  setNavigationTarget({ href, label: `Loading ${label}` });
                }
              }}
              onClick={(event) => {
                if (dirty) {
                  event.preventDefault();
                  requestNavigation(href, label);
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
        <Link
          href="/dashboard/settings"
          prefetch
          className={`nav-item ${pathname === "/dashboard/settings" ? "nav-item-active" : ""}`}
          onNavigate={() => {
            if (pathname !== "/dashboard/settings") {
              setOpen(false);
              setNavigationTarget({ href: "/dashboard/settings", label: "Loading Guild Settings" });
            }
          }}
          onClick={(event) => {
            if (dirty) {
              event.preventDefault();
              requestNavigation("/dashboard/settings", "Guild Settings");
            }
          }}
        >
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

      {(pendingHref || pendingGuildId) && (
        <div className="fixed inset-0 z-[70] grid place-items-center bg-[#020817]/75 px-4 backdrop-blur-sm">
          <div className="app-panel w-full max-w-md p-5" role="dialog" aria-modal="true" aria-labelledby="unsaved-title">
            <h2 id="unsaved-title" className="text-base font-semibold">Unsaved settings</h2>
            <p className="mt-2 text-sm leading-6 text-[#91a1bc]">You have changes that have not been saved. Leave without saving?</p>
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" onClick={() => { setPendingHref(null); setPendingGuildId(null); }} className="h-10 rounded-md border border-white/[0.12] px-4 text-sm text-[#b9c6da]">Cancel</button>
              <button type="button" onClick={() => {
                const href = pendingHref;
                const guildId = pendingGuildId;
                setPendingHref(null);
                setPendingGuildId(null);
                if (guildId) void switchGuild(guildId);
                else if (href) navigate(href, href === "/dashboard/settings" ? "Guild Settings" : navItems.find((item) => item.href === href)?.label ?? "page");
              }} className="h-10 rounded-md border border-red-400/25 px-4 text-sm text-red-300">Leave without saving</button>
            </div>
          </div>
        </div>
      )}

      <div className="min-w-0 flex-1">
        {navigationLabel && (
          <div className="fixed right-4 top-3 z-[80] flex items-center gap-2 rounded-full border border-sky-300/20 bg-[#0b1731]/95 px-3 py-2 text-xs text-sky-100 shadow-lg shadow-black/20 backdrop-blur" role="status" aria-live="polite">
            <LoaderCircle size={14} className="animate-spin text-sky-300" />
            {navigationLabel}
          </div>
        )}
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
