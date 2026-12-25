"use client";

import { useState } from "react";
import { TooltipProvider } from "@radix-ui/react-tooltip";
import { cn } from "@/lib/utils/cn";
import { BottomNav } from "./BottomNav";
import { MoreSheet } from "./MoreSheet";
import { Sidebar } from "./Sidebar";
import { TopBar } from "./TopBar";

import {
  STUDENT_BOTTOM_NAV_KEYS,
  STUDENT_MORE_SHEET_KEYS,
  STUDENT_PRIMARY_NAV,
  type NavItem,
} from "./nav-items";

export interface AppShellProps {
  children: React.ReactNode;
  userName?: string;
  unreadCount?: number;
  wide?: boolean;
  navItems?: NavItem[];
  bottomKeys?: readonly string[];
  moreKeys?: readonly string[];
  homeHref?: string;
  profileHref?: string | null;
  portalLabel?: string;
  hideNotifications?: boolean;
  onLogout?: () => void;
}

/**
 * Responsive application shell:
 * - Desktop (>= lg): collapsible Sidebar + TopBar
 * - Tablet (md..lg): 72px icon rail + TopBar
 * - Mobile (< md): TopBar + sticky BottomNav + MoreSheet
 */
export function AppShell({
  children,
  userName,
  unreadCount = 0,
  wide = false,
  navItems = STUDENT_PRIMARY_NAV,
  bottomKeys = STUDENT_BOTTOM_NAV_KEYS,
  moreKeys = STUDENT_MORE_SHEET_KEYS,
  homeHref = "/home",
  profileHref = "/profile",
  portalLabel,
  hideNotifications = false,
  onLogout,
}: AppShellProps) {
  const [moreOpen, setMoreOpen] = useState(false);

  return (
    <TooltipProvider delayDuration={300}>
    <div className="flex min-h-dvh bg-background text-foreground">
      <Sidebar unreadCount={unreadCount} navItems={navItems} homeHref={homeHref} />

      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar
          userName={userName}
          unreadCount={unreadCount}
          homeHref={homeHref}
          profileHref={profileHref}
          portalLabel={portalLabel}
          hideNotifications={hideNotifications}
          onOpenMore={() => setMoreOpen(true)}
          onLogout={onLogout}
        />

        <main
          id="main-content"
          className={cn(
            "mx-auto w-full flex-1 px-4 pt-5 pb-24 md:px-6 md:pt-6 md:pb-10 lg:px-8 lg:pt-8",
            wide ? "max-w-[1440px]" : "max-w-[1200px]",
          )}
        >
          {children}
        </main>
      </div>

      <BottomNav unreadCount={unreadCount} navItems={navItems} bottomKeys={bottomKeys} />
      <MoreSheet
        open={moreOpen}
        onOpenChange={setMoreOpen}
        onLogout={onLogout}
        navItems={navItems}
        moreKeys={moreKeys}
      />
    </div>
    </TooltipProvider>
  );
}
