"use client";

import { Suspense } from "react";
import { useQuery } from "@tanstack/react-query";
import { AppShell } from "@/components/layout/AppShell";
import { SessionExpiredDialog } from "@/features/auth/components/SessionExpiredDialog";
import { useLogoutMutation } from "@/features/auth/hooks/use-auth";
import { apiFetch } from "@/lib/api/client";
import { qk } from "@/lib/api/queryKeys";
import { NOTIFICATION_POLL_INTERVAL_MS } from "@/lib/config/constants";
import type { User } from "@/types/domain";

export interface AuthenticatedStudentShellProps {
  user: User;
  children: React.ReactNode;
}

/** Client shell wiring AppShell, unread notification count, logout, and 401 session-expiry modal. */
export function AuthenticatedStudentShell({ user, children }: AuthenticatedStudentShellProps) {
  const logout = useLogoutMutation();
  const { data: unreadData } = useQuery({
    queryKey: qk.unread,
    queryFn: () => apiFetch<{ count: number }>("/notifications/unread-count/"),
    staleTime: 30_000,
    refetchInterval: () =>
      typeof document !== "undefined" && document.visibilityState === "hidden"
        ? false
        : NOTIFICATION_POLL_INTERVAL_MS,
  });

  return (
    <AppShell
      userName={user.fullName}
      unreadCount={unreadData?.count ?? 0}
      onLogout={() => logout.mutate()}
    >
      {children}
      <Suspense fallback={null}>
        <SessionExpiredDialog />
      </Suspense>
    </AppShell>
  );
}
