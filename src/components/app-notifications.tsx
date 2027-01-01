"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { CircleAlert, CircleCheck, X } from "lucide-react";

type NotificationType = "success" | "error";
type Notification = { id: number; message: string; type: NotificationType };
type NotificationContextValue = { notify: (message: string, type?: NotificationType) => void };

const NotificationContext = createContext<NotificationContextValue | null>(null);

export function useAppNotifications() {
  const context = useContext(NotificationContext);
  if (!context) throw new Error("useAppNotifications must be used inside AppNotifications.");
  return context;
}

export function AppNotifications({ children }: { children: ReactNode }) {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const nextId = useRef(0);

  const dismiss = useCallback((id: number) => {
    setNotifications((current) => current.filter((notification) => notification.id !== id));
  }, []);

  const notify = useCallback((message: string, type: NotificationType = "success") => {
    const id = ++nextId.current;
    setNotifications((current) => [...current.slice(-2), { id, message, type }]);
  }, []);

  useEffect(() => {
    const timers = notifications.map((notification) => window.setTimeout(
      () => dismiss(notification.id),
      notification.type === "error" ? 8000 : 5000,
    ));
    return () => timers.forEach(window.clearTimeout);
  }, [dismiss, notifications]);

  return (
    <NotificationContext.Provider value={{ notify }}>
      {children}
      <div className="pointer-events-none fixed left-1/2 top-4 z-[120] flex w-[min(24rem,calc(100vw-2rem))] -translate-x-1/2 flex-col gap-2 sm:top-6" aria-label="Notifications">
        {notifications.map((notification) => {
          const isError = notification.type === "error";
          const Icon = isError ? CircleAlert : CircleCheck;
          return (
            <div
              key={notification.id}
              role={isError ? "alert" : "status"}
              aria-live={isError ? "assertive" : "polite"}
              className={`notification-enter pointer-events-auto flex items-start gap-3 rounded-lg border px-4 py-3 text-sm shadow-[0_16px_48px_rgba(0,0,0,0.4)] backdrop-blur-xl ${
                isError
                  ? "border-red-300/25 bg-[#2a1421]/95 text-red-100"
                  : "border-emerald-300/20 bg-[#10251f]/95 text-emerald-100"
              }`}
            >
              <Icon size={17} className={`mt-0.5 shrink-0 ${isError ? "text-red-300" : "text-emerald-300"}`} aria-hidden="true" />
              <p className="min-w-0 flex-1 leading-5">{notification.message}</p>
              <button
                type="button"
                aria-label="Dismiss notification"
                onClick={() => dismiss(notification.id)}
                className="grid size-6 shrink-0 place-items-center rounded text-current/70 transition hover:bg-white/[0.08] hover:text-current"
              >
                <X size={14} aria-hidden="true" />
              </button>
            </div>
          );
        })}
      </div>
    </NotificationContext.Provider>
  );
}
