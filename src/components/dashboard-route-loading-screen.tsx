"use client";

import { usePathname } from "next/navigation";
import { DashboardLoadingScreen } from "@/components/dashboard-loading-screen";

const loadingPages: Record<string, { title: string; layout: "overview" | "members" | "wars" | "attendance" | "roles" | "logs" | "settings" }> = {
  "/dashboard": { title: "Dashboard", layout: "overview" },
  "/dashboard/members": { title: "Members", layout: "members" },
  "/dashboard/club-wars": { title: "Wars", layout: "wars" },
  "/dashboard/attendance": { title: "Attendance", layout: "attendance" },
  "/dashboard/roles": { title: "Guild Roles", layout: "roles" },
  "/dashboard/logs": { title: "Admin Activity Logs", layout: "logs" },
  "/dashboard/settings": { title: "Guild Settings", layout: "settings" },
};

export function DashboardRouteLoadingScreen() {
  const pathname = usePathname();
  const page = loadingPages[pathname] ?? loadingPages["/dashboard"];

  return <DashboardLoadingScreen title={page.title} layout={page.layout} />;
}
