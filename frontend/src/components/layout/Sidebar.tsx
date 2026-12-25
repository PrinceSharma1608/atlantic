"use client";
import { ActivityDot } from "./StudentActivity";

import { useCallback, useContext } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { QueryClientContext } from "@tanstack/react-query";
import { m } from "framer-motion";
import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@radix-ui/react-tooltip";
import { Logo } from "@/components/brand/Logo";
import { interactiveTap, spring, staggerContainer, fadeUp } from "@/components/motion/variants";
import { useSupportsHover } from "@/hooks/use-media-query";
import { apiFetch } from "@/lib/api/client";
import { qk } from "@/lib/api/queryKeys";
import { API_ROUTES } from "@/lib/api/routes";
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
  const queryClient = useContext(QueryClientContext);
  const collapsed = useUiStore((s) => s.sidebarCollapsed);
  const toggleSidebar = useUiStore((s) => s.toggleSidebar);

  const prefetchRouteData = useCallback(
    (href: string) => {
      if (!queryClient) return;
      const map: Record<string, { queryKey: readonly unknown[]; path: string }> = {
        "/home": { queryKey: qk.dash.student, path: API_ROUTES.dash.student },
        "/jobs": { queryKey: qk.placements.jobs, path: API_ROUTES.placements.jobs },
        "/applications": { queryKey: qk.placements.applications, path: API_ROUTES.placements.applications },
        "/profile": { queryKey: qk.biodata.personal, path: API_ROUTES.biodata.personal },
        "/admin/dashboard": { queryKey: qk.dash.tpo(), path: API_ROUTES.dash.tpo },
      };
      const target = map[href];
      if (!target) return;
      void queryClient.prefetchQuery({
        queryKey: target.queryKey,
        queryFn: ({ signal }) => apiFetch(target.path, { signal }),
        staleTime: 45_000,
      });
    },
    [queryClient],
  );
  const supportsHover = useSupportsHover();

  return (
    <aside
      aria-label="Primary navigation"
      className={cn(
        "border-border bg-sidebar hidden shrink-0 border-r md:flex md:flex-col",
        "sticky top-0 h-dvh transition-[width] duration-200",
        "md:w-[72px]",
        collapsed ? "lg:w-[72px]" : "lg:w-[264px]",
      )}
    >
      <div className="border-border flex h-16 items-center justify-between border-b px-4">
        <Link
          href={homeHref}
          aria-label="MUJ ATLANTIC"
          className="text-foreground flex min-h-11 items-center rounded-sm font-semibold"
        >
          <Logo showWordmark={!collapsed} wordmarkClassName="md:hidden lg:block" />
        </Link>

        <button
          type="button"
          onClick={toggleSidebar}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          aria-expanded={!collapsed}
          className="text-muted-foreground hover:bg-surface-muted hover:text-foreground hidden h-9 w-9 items-center justify-center rounded-sm transition-colors lg:inline-flex"
        >
          {collapsed ? (
            <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
          ) : (
            <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
          )}
        </button>
      </div>

      <m.nav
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
            <m.div
              key={item.key}
              variants={fadeUp}
              whileHover={supportsHover ? { x: 2 } : undefined}
              whileTap={interactiveTap}
            >
              <Link
                href={item.href}
                onMouseEnter={() => prefetchRouteData(item.href)}
                onFocus={() => prefetchRouteData(item.href)}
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
                  <m.span
                    layoutId="sidebar-active-pill"
                    transition={spring}
                    className="bg-primary absolute inset-y-1.5 left-0 w-1 rounded-r-full"
                    aria-hidden="true"
                  />
                ) : null}
                <span className="relative">
                  <Icon className="h-5 w-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                  <ActivityDot section={item.key} />
                </span>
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
                      "rounded-pill bg-primary text-primary-foreground ml-auto inline-flex min-w-5 items-center justify-center px-1.5 py-0.5 text-[11px] font-semibold tabular-nums",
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
            </m.div>
          );

          return (
            <Tooltip key={item.key}>
              <TooltipTrigger asChild>{linkEl}</TooltipTrigger>
              <TooltipContent
                side="right"
                className={cn(
                  "border-border bg-surface text-foreground shadow-card z-50 rounded-sm border px-2.5 py-1.5 text-xs font-medium",
                  isIconOnlyDesktop ? "block" : "lg:hidden",
                )}
              >
                {item.label}
              </TooltipContent>
            </Tooltip>
          );
        })}
      </m.nav>
    </aside>
  );
}
