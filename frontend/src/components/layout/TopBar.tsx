"use client";

import Link from "next/link";
import { Bell, LogOut, Menu, Moon, Sun, User } from "lucide-react";
import { motion } from "framer-motion";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@radix-ui/react-dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@radix-ui/react-tooltip";
import { interactiveHover, interactiveTap } from "@/components/motion/variants";
import { useTheme } from "@/components/providers/theme-provider";
import { useSupportsHover } from "@/hooks/use-media-query";

export interface TopBarProps {
  userName?: string;
  unreadCount?: number;
  homeHref?: string;
  profileHref?: string | null;
  portalLabel?: string;
  hideNotifications?: boolean;
  onOpenMore?: () => void;
  onLogout?: () => void;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 0 || !parts[0]) return "MK";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

/** Persistent top bar across mobile (logo, bell, avatar, more) and desktop (theme, bell, user menu). */
export function TopBar({
  userName = "Student",
  unreadCount = 0,
  homeHref = "/home",
  profileHref = "/profile",
  portalLabel = "Manipal University Jaipur · Placement Portal",
  hideNotifications = false,
  onOpenMore,
  onLogout,
}: TopBarProps) {
  const { resolvedTheme, toggleTheme } = useTheme();
  const supportsHover = useSupportsHover();
  const initials = getInitials(userName);

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-border bg-surface/90 px-4 backdrop-blur-md md:px-6 lg:px-8">
      <div className="flex items-center gap-3 md:hidden">
        <Link href={homeHref} className="flex min-h-11 items-center gap-2.5 font-semibold">
          <span className="flex h-8 w-8 items-center justify-center rounded-sm bg-primary text-sm font-bold text-primary-foreground">
            K
          </span>
          <span className="text-base tracking-tight text-foreground">MUJ Kite</span>
        </Link>
      </div>

      <div className="hidden items-center gap-2 md:flex">
        <span className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
          {portalLabel}
        </span>
      </div>

      <div className="flex items-center gap-1.5 sm:gap-2">
        <Tooltip>
          <TooltipTrigger asChild>
            <motion.button
              type="button"
              onClick={toggleTheme}
              whileHover={supportsHover ? interactiveHover : undefined}
              whileTap={interactiveTap}
              aria-label={
                resolvedTheme === "dark" ? "Switch to light mode" : "Switch to dark mode"
              }
              className="hidden h-11 w-11 items-center justify-center rounded-sm text-muted-foreground transition-colors hover:bg-surface-muted hover:text-foreground md:inline-flex"
            >
              {resolvedTheme === "dark" ? (
                <Sun className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
              ) : (
                <Moon className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
              )}
            </motion.button>
          </TooltipTrigger>
          <TooltipContent className="z-50 rounded-sm border border-border bg-surface px-2.5 py-1 text-xs font-medium text-foreground shadow-card">
            {resolvedTheme === "dark" ? "Light theme" : "Dark theme"}
          </TooltipContent>
        </Tooltip>

        {!hideNotifications ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <motion.div
                whileHover={supportsHover ? interactiveHover : undefined}
                whileTap={interactiveTap}
              >
                <Link
                  href="/notifications"
                  aria-label={`Notifications${unreadCount > 0 ? ` (${unreadCount} unread)` : ""}`}
                  className="relative inline-flex h-11 w-11 items-center justify-center rounded-sm text-muted-foreground transition-colors hover:bg-surface-muted hover:text-foreground"
                >
                  <Bell className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
                  {unreadCount > 0 ? (
                    <span className="absolute top-1.5 right-1.5 inline-flex h-4 min-w-4 items-center justify-center rounded-pill bg-primary px-1 text-[10px] font-bold text-primary-foreground tabular-nums">
                      {unreadCount > 99 ? "99+" : unreadCount}
                    </span>
                  ) : null}
                </Link>
              </motion.div>
            </TooltipTrigger>
            <TooltipContent className="z-50 rounded-sm border border-border bg-surface px-2.5 py-1 text-xs font-medium text-foreground shadow-card">
              Notifications
            </TooltipContent>
          </Tooltip>
        ) : null}

        {profileHref ? (
          <Link
            href={profileHref}
            aria-label="My Profile"
            className="inline-flex h-11 w-11 items-center justify-center rounded-pill md:hidden"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-pill bg-primary-soft text-xs font-bold text-primary-soft-foreground">
              {initials}
            </span>
          </Link>
        ) : null}

        <button
          type="button"
          onClick={onOpenMore}
          aria-label="Open more navigation"
          className="inline-flex h-11 w-11 items-center justify-center rounded-sm text-muted-foreground transition-colors hover:bg-surface-muted hover:text-foreground md:hidden"
        >
          <Menu className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
        </button>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <motion.button
              type="button"
              whileHover={supportsHover ? interactiveHover : undefined}
              whileTap={interactiveTap}
              aria-label="Account menu"
              className="hidden h-11 items-center gap-2.5 rounded-pill border border-border bg-surface px-2.5 pr-3 text-sm font-medium text-foreground transition-colors hover:bg-surface-muted md:inline-flex"
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-pill bg-primary-soft text-xs font-bold text-primary-soft-foreground">
                {initials}
              </span>
              <span className="max-w-36 truncate">{userName}</span>
            </motion.button>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align="end"
            sideOffset={8}
            className="z-50 min-w-48 rounded-md border border-border bg-surface p-1.5 shadow-elevated"
          >
            {profileHref ? (
              <>
                <DropdownMenuItem asChild>
                  <Link
                    href={profileHref}
                    className="flex min-h-10 cursor-pointer items-center gap-2 rounded-sm px-3 py-2 text-sm text-foreground outline-none hover:bg-surface-muted focus:bg-surface-muted"
                  >
                    <User className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                    <span>My Profile</span>
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuSeparator className="my-1 h-px bg-border" />
              </>
            ) : null}
            <DropdownMenuItem
              onSelect={() => onLogout?.()}
              className="flex min-h-10 cursor-pointer items-center gap-2 rounded-sm px-3 py-2 text-sm text-danger outline-none hover:bg-danger-soft focus:bg-danger-soft"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span>Log out</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
