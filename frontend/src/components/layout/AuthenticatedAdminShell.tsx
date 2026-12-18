"use client";

import { Suspense } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { ADMIN_BOTTOM_NAV_KEYS, ADMIN_MORE_SHEET_KEYS, ADMIN_PRIMARY_NAV } from "@/components/layout/nav-items";
import { SessionExpiredDialog } from "@/features/auth/components/SessionExpiredDialog";
import { useLogoutMutation } from "@/features/auth/hooks/use-auth";
import type { User } from "@/types/domain";

export interface AuthenticatedAdminShellProps {
  user: User;
  children: React.ReactNode;
}

/** Placement Cell (TPO) admin shell wrapping AppShell, role navigation, logout, and 401 modal. */
export function AuthenticatedAdminShell({ user, children }: AuthenticatedAdminShellProps) {
  const logout = useLogoutMutation();

  return (
    <AppShell
      userName={user.fullName || "Placement Cell TPO"}
      navItems={ADMIN_PRIMARY_NAV}
      bottomKeys={ADMIN_BOTTOM_NAV_KEYS}
      moreKeys={ADMIN_MORE_SHEET_KEYS}
      homeHref="/admin/dashboard"
      profileHref={null}
      portalLabel="Manipal University Jaipur · TPO Admin"
      hideNotifications
      wide
      onLogout={() => logout.mutate()}
    >
      {children}
      <Suspense fallback={null}>
        <SessionExpiredDialog />
      </Suspense>
    </AppShell>
  );
}
