"use client";

import { useEffect } from "react";
import { useAppNotifications } from "@/components/app-notifications";

export function AuthStatus({ auth, reason, verificationError }: { auth?: string; reason?: string; verificationError?: string }) {
  const { notify } = useAppNotifications();

  useEffect(() => {
    if (auth === "failed") notify(`Discord sign-in failed: ${reason ?? "Authentication failed"}`, "error");
    if (verificationError) notify(verificationError, "error");
  }, [auth, notify, reason, verificationError]);

  return null;
}
