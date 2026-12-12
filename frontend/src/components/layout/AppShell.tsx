"use client";

import { useState } from "react";
import { cn } from "@/lib/utils/cn";
import { BottomNav } from "./BottomNav";
import { MoreSheet } from "./MoreSheet";
import { Sidebar } from "./Sidebar";
import { TopBar } from "./TopBar";

export interface AppShellProps {
  children: React.ReactNode;
  userName?: string;
  unreadCount?: number;
  wide?: boolean;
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
  onLogout,
}: AppShellProps) {
  const [moreOpen, setMoreOpen] = useState(false);

  return (
    <div className="flex min-h-dvh bg-background text-foreground">
      <Sidebar unreadCount={unreadCount} />

      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar
          userName={userName}
          unreadCount={unreadCount}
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

      <BottomNav unreadCount={unreadCount} />
      <MoreSheet open={moreOpen} onOpenChange={setMoreOpen} onLogout={onLogout} />
    </div>
  );
}
