"use client";

import { Suspense } from "react";
import { AppShell } from "@/components/layout/AppShell";
import {
  ADMIN_BOTTOM_NAV_KEYS,
  ADMIN_MORE_SHEET_KEYS,
  ADMIN_PRIMARY_NAV,
  APP_ADMIN_BOTTOM_KEYS,
  APP_ADMIN_NAV,
} from "@/components/layout/nav-items";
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
  const isAppAdmin = user.staffRole === "Admin";

  return (
    <AppShell
      userName={user.fullName || (isAppAdmin ? "App Admin" : "Placement Cell TPO")}
      navItems={isAppAdmin ? APP_ADMIN_NAV : ADMIN_PRIMARY_NAV}
      bottomKeys={isAppAdmin ? APP_ADMIN_BOTTOM_KEYS : ADMIN_BOTTOM_NAV_KEYS}
      moreKeys={isAppAdmin ? [] : ADMIN_MORE_SHEET_KEYS}
      homeHref={isAppAdmin ? "/app-admin" : "/admin/dashboard"}
      profileHref={null}
      portalLabel={
        isAppAdmin
          ? "Manipal University Jaipur · App Admin"
          : "Manipal University Jaipur · TPO Admin"
      }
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
