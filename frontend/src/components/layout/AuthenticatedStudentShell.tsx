"use client";

import { Suspense } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { SessionExpiredDialog } from "@/features/auth/components/SessionExpiredDialog";
import { useLogoutMutation } from "@/features/auth/hooks/use-auth";
import { useUnreadCountQuery } from "@/features/notifications/hooks/use-notifications";
import { capabilities } from "@/lib/config/capabilities";
import type { User } from "@/types/domain";

export interface AuthenticatedStudentShellProps {
  user: User;
  children: React.ReactNode;
}

/** Client shell wiring AppShell, unread notification count polling, logout, and 401 modal. */
export function AuthenticatedStudentShell({ user, children }: AuthenticatedStudentShellProps) {
  const logout = useLogoutMutation();
  const { data: unreadData } = useUnreadCountQuery();

  return (
    <AppShell
      userName={user.fullName || "Student"}
      unreadCount={capabilities.notificationsFeed ? (unreadData?.count ?? 0) : 0}
      hideNotifications={!capabilities.notificationsFeed}
      onLogout={() => logout.mutate()}
    >
      {children}
      <Suspense fallback={null}>
        <SessionExpiredDialog />
      </Suspense>
    </AppShell>
  );
}
