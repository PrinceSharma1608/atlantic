"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "framer-motion";
import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@radix-ui/react-tooltip";
import { interactiveTap, spring, staggerContainer, fadeUp } from "@/components/motion/variants";
import { useSupportsHover } from "@/hooks/use-media-query";
import { cn } from "@/lib/utils/cn";
import { useUiStore } from "@/stores/ui-store";
import { STUDENT_PRIMARY_NAV, type NavItem } from "./nav-items";

export interface SidebarProps {
  unreadCount?: number;
  navItems?: NavItem[];
  homeHref?: string;
}

/** Desktop (collapsible) & tablet (icon-rail) left navigation sidebar. */
export function Sidebar({
  unreadCount = 0,
  navItems = STUDENT_PRIMARY_NAV,
  homeHref = "/home",
}: SidebarProps) {
  const pathname = usePathname();
  const collapsed = useUiStore((s) => s.sidebarCollapsed);
  const toggleSidebar = useUiStore((s) => s.toggleSidebar);
  const supportsHover = useSupportsHover();

  return (
    <aside
      aria-label="Primary navigation"
      className={cn(
        "hidden shrink-0 border-r border-border bg-sidebar md:flex md:flex-col",
        "sticky top-0 h-dvh transition-[width] duration-200",
        "md:w-[72px]",
        collapsed ? "lg:w-[72px]" : "lg:w-[264px]",
      )}
    >
      <div className="flex h-16 items-center justify-between border-b border-border px-4">
        <Link
          href={homeHref}
          className="flex min-h-11 items-center gap-3 rounded-sm font-semibold text-foreground"
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-sm bg-primary text-sm font-bold text-primary-foreground">
            K
          </span>
          <span
            className={cn(
              "truncate text-base tracking-tight",
              "md:hidden",
              collapsed ? "lg:hidden" : "lg:inline",
            )}
          >
            MUJ Kite
          </span>
        </Link>

        <button
          type="button"
          onClick={toggleSidebar}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          aria-expanded={!collapsed}
          className="hidden h-9 w-9 items-center justify-center rounded-sm text-muted-foreground transition-colors hover:bg-surface-muted hover:text-foreground lg:inline-flex"
        >
          {collapsed ? (
            <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
          ) : (
            <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
          )}
        </button>
      </div>

      <motion.nav
        variants={staggerContainer}
        initial="hidden"
        animate="show"
        className="flex-1 space-y-1 overflow-y-auto px-3 py-4"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
          const showBadge = item.key === "notifications" && unreadCount > 0;
          const isIconOnlyDesktop = collapsed;

          const linkEl = (
            <motion.div
              key={item.key}
              variants={fadeUp}
              whileHover={supportsHover ? { x: 2 } : undefined}
              whileTap={interactiveTap}
            >
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                aria-label={item.label}
                className={cn(
                  "group relative flex min-h-11 items-center gap-3 rounded-sm px-3 py-2 text-sm font-medium transition-colors",
                  active
                    ? "bg-primary-soft text-primary-soft-foreground"
                    : "text-muted-foreground hover:bg-surface-muted hover:text-foreground",
                  "md:justify-center",
                  isIconOnlyDesktop ? "lg:justify-center" : "lg:justify-start",
                )}
              >
                {active ? (
                  <motion.span
                    layoutId="sidebar-active-pill"
                    transition={spring}
                    className="absolute inset-y-1.5 left-0 w-1 rounded-r-full bg-primary"
                    aria-hidden="true"
                  />
                ) : null}
                <Icon className="h-5 w-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                <span
                  className={cn(
                    "truncate md:hidden",
                    isIconOnlyDesktop ? "lg:hidden" : "lg:inline",
                  )}
                >
                  {item.label}
                </span>
                {showBadge ? (
                  <span
                    className={cn(
                      "ml-auto inline-flex min-w-5 items-center justify-center rounded-pill bg-primary px-1.5 py-0.5 text-[11px] font-semibold text-primary-foreground tabular-nums",
                      "md:absolute md:top-1.5 md:right-1.5 md:ml-0 md:h-4 md:min-w-4 md:px-1 md:text-[10px]",
                      isIconOnlyDesktop
                        ? "lg:absolute lg:top-1.5 lg:right-1.5 lg:ml-0"
                        : "lg:static lg:ml-auto lg:h-auto lg:min-w-5 lg:px-1.5 lg:text-[11px]",
                    )}
                  >
                    {unreadCount > 99 ? "99+" : unreadCount}
                  </span>
                ) : null}
              </Link>
            </motion.div>
          );

          return (
            <Tooltip key={item.key}>
              <TooltipTrigger asChild>{linkEl}</TooltipTrigger>
              <TooltipContent
                side="right"
                className={cn(
                  "z-50 rounded-sm border border-border bg-surface px-2.5 py-1.5 text-xs font-medium text-foreground shadow-card",
                  isIconOnlyDesktop ? "block" : "lg:hidden",
                )}
              >
                {item.label}
              </TooltipContent>
            </Tooltip>
          );
        })}
      </motion.nav>
    </aside>
  );
}
