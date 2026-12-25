"use client";
import { ActivityDot } from "./StudentActivity";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { KeyRound, LogOut, Moon, Sun, X } from "lucide-react";
import { slideUp, staggerContainer, fadeUp, interactiveTap } from "@/components/motion/variants";
import { useTheme } from "@/components/providers/theme-provider";
import { cn } from "@/lib/utils/cn";
import { STUDENT_MORE_SHEET_KEYS, STUDENT_PRIMARY_NAV, type NavItem } from "./nav-items";

export interface MoreSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onLogout?: () => void;
  navItems?: NavItem[];
  moreKeys?: readonly string[];
}

/** Mobile bottom sheet holding secondary navigation, theme switch, and logout. */
export function MoreSheet({
  open,
  onOpenChange,
  onLogout,
  navItems = STUDENT_PRIMARY_NAV,
  moreKeys = STUDENT_MORE_SHEET_KEYS,
}: MoreSheetProps) {
  const pathname = usePathname();
  const { resolvedTheme, toggleTheme } = useTheme();

  const secondaryItems = moreKeys
    .map((key) => navItems.find((item) => item.key === key))
    .filter((item): item is NonNullable<typeof item> => Boolean(item));

  return (
    <AnimatePresence>
      {open ? (
        <div
          className="fixed inset-0 z-50 md:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="More navigation"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => onOpenChange(false)}
            className="fixed inset-0 bg-black/50 backdrop-blur-[2px]"
          />

          <motion.div
            variants={slideUp}
            initial="hidden"
            animate="show"
            exit="exit"
            className="pb-safe border-border bg-surface shadow-elevated fixed inset-x-0 bottom-0 z-50 max-h-[85dvh] overflow-y-auto rounded-t-lg border-t px-4 pt-3 pb-5"
          >
            <div className="bg-border mx-auto mb-3 h-1.5 w-10 rounded-full" aria-hidden="true" />
            <div className="mb-3 flex items-center justify-between">
              <span className="text-foreground text-sm font-semibold">More</span>
              <button
                type="button"
                onClick={() => onOpenChange(false)}
                aria-label="Close menu"
                className="text-muted-foreground hover:bg-surface-muted hover:text-foreground inline-flex h-11 w-11 items-center justify-center rounded-sm"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <motion.ul
              variants={staggerContainer}
              initial="hidden"
              animate="show"
              className="space-y-1"
            >
              {secondaryItems.map((item) => {
                const Icon = item.icon;
                const active = pathname === item.href;
                return (
                  <motion.li key={item.key} variants={fadeUp} whileTap={interactiveTap}>
                    <Link
                      href={item.href}
                      onClick={() => onOpenChange(false)}
                      className={cn(
                        "flex min-h-11 items-center gap-3 rounded-sm px-3 py-2.5 text-sm font-medium transition-colors",
                        active
                          ? "bg-primary-soft text-primary-soft-foreground"
                          : "text-foreground hover:bg-surface-muted",
                      )}
                    >
                      <Icon className="h-5 w-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                      <span className="relative pr-2">
                        {item.label}
                        <ActivityDot section={item.key} />
                      </span>
                    </Link>
                  </motion.li>
                );
              })}

              <motion.li variants={fadeUp} whileTap={interactiveTap}>
                <Link
                  href="/change-password"
                  onClick={() => onOpenChange(false)}
                  className="text-foreground hover:bg-surface-muted flex min-h-11 items-center gap-3 rounded-sm px-3 py-2.5 text-sm font-medium"
                >
                  <KeyRound className="h-5 w-5" aria-hidden="true" />
                  Change password
                </Link>
              </motion.li>
              <motion.li variants={fadeUp} whileTap={interactiveTap}>
                <button
                  type="button"
                  onClick={toggleTheme}
                  className="text-foreground hover:bg-surface-muted flex min-h-11 w-full items-center justify-between rounded-sm px-3 py-2.5 text-sm font-medium transition-colors"
                >
                  <span className="flex items-center gap-3">
                    {resolvedTheme === "dark" ? (
                      <Sun className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
                    ) : (
                      <Moon className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
                    )}
                    <span>Appearance</span>
                  </span>
                  <span className="rounded-pill bg-surface-muted text-muted-foreground px-2.5 py-0.5 text-xs capitalize">
                    {resolvedTheme}
                  </span>
                </button>
              </motion.li>

              <motion.li variants={fadeUp} whileTap={interactiveTap}>
                <button
                  type="button"
                  onClick={() => {
                    onOpenChange(false);
                    onLogout?.();
                  }}
                  className="text-danger hover:bg-danger-soft flex min-h-11 w-full items-center gap-3 rounded-sm px-3 py-2.5 text-sm font-medium transition-colors"
                >
                  <LogOut className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
                  <span>Log out</span>
                </button>
              </motion.li>
            </motion.ul>
          </motion.div>
        </div>
      ) : null}
    </AnimatePresence>
  );
}
