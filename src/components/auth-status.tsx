"use client";

import { useEffect } from "react";
import { useAppNotifications } from "@/components/app-notifications";

export function AuthStatus({ auth, reason }: { auth?: string; reason?: string }) {
  const { notify } = useAppNotifications();

  useEffect(() => {
    if (auth === "failed") notify(`Discord sign-in failed: ${reason ?? "Authentication failed"}`, "error");
  }, [auth, notify, reason]);

  return null;
}
