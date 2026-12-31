import type { Metadata } from "next";
import { AppNotifications } from "@/components/app-notifications";
import "./globals.css";

export const metadata: Metadata = {
  title: "Guild Ledger | RAN Guild Attendance & Salary Tracking",
  description: "Record RAN guild CW and TW attendance, manage members, and track earned salary from saved session records through payment.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full"><AppNotifications>{children}</AppNotifications></body>
    </html>
  );
}
