"use client";
import { ActivityDot } from "./StudentActivity";

import { useContext } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { QueryClientContext } from "@tanstack/react-query";
import { m } from "framer-motion";
import { interactiveTap, spring } from "@/components/motion/variants";
import { prefetchRouteData } from "@/lib/api/prefetch";
import { cn } from "@/lib/utils/cn";
import { STUDENT_BOTTOM_NAV_KEYS, STUDENT_PRIMARY_NAV, type NavItem } from "./nav-items";

export interface BottomNavProps {
  unreadCount?: number;
  navItems?: NavItem[];
  bottomKeys?: readonly string[];
}

/** Mobile (< md) sticky bottom tab bar with safe-area padding and 44px+ targets. */
export function BottomNav({
  unreadCount = 0,
  navItems = STUDENT_PRIMARY_NAV,
  bottomKeys = STUDENT_BOTTOM_NAV_KEYS,
}: BottomNavProps) {
  const pathname = usePathname();
  const queryClient = useContext(QueryClientContext);
  const items = bottomKeys
    .map((key) => navItems.find((item) => item.key === key))
    .filter((item): item is NonNullable<typeof item> => Boolean(item));

  return (
    <nav
      aria-label="Mobile navigation"
      className="pb-safe border-border bg-surface/95 fixed inset-x-0 bottom-0 z-40 border-t backdrop-blur-md md:hidden"
    >
      <ul
        className={cn(
          "grid items-stretch",
          items.length === 3 ? "grid-cols-3" : items.length === 4 ? "grid-cols-4" : "grid-cols-5",
        )}
      >
        {items.map((item) => {
          const Icon = item.icon;
          const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
          const showBadge = item.key === "notifications" && unreadCount > 0;
          const label = item.mobileLabel ?? item.label;

          return (
            <li key={item.key} className="flex">
              <m.div whileTap={interactiveTap} className="flex flex-1">
                <Link
                  href={item.href}
                  onTouchStart={() => prefetchRouteData(queryClient, item.href)}
                  onFocus={() => prefetchRouteData(queryClient, item.href)}
                  aria-current={active ? "page" : undefined}
                  aria-label={item.label}
                  className={cn(
                    "relative flex min-h-14 w-full flex-col items-center justify-center gap-0.5 px-1 py-1.5 text-[11px] font-medium transition-colors",
                    active ? "text-primary" : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {active ? (
                    <m.span
                      layoutId="bottomnav-indicator"
                      transition={spring}
                      className="bg-primary absolute top-0 h-0.5 w-8 rounded-full"
                      aria-hidden="true"
                    />
                  ) : null}
                  <span className="relative">
                    <Icon className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
                    <ActivityDot section={item.key} />
                    {showBadge ? (
                      <span className="rounded-pill bg-primary text-primary-foreground absolute -top-1.5 -right-2 inline-flex h-4 min-w-4 items-center justify-center px-1 text-[10px] font-bold tabular-nums">
                        {unreadCount > 99 ? "99+" : unreadCount}
                      </span>
                    ) : null}
                  </span>
                  <span className="truncate">{label}</span>
                </Link>
              </m.div>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
