"use client";

import Image from "next/image";
import Link from "next/link";
import { Moon, Sun } from "lucide-react";
import { useTheme } from "@/components/providers/theme-provider";
import { cn } from "@/lib/utils/cn";

export interface AuthShellProps {
  children: React.ReactNode;
  variant?: "split" | "centered";
  cardMaxWidthClassName?: string;
}

/**
 * Responsive auth layout:
 * - `split` (login/signup): 2-column campus split on >= lg; blurred/darkened hero backdrop on < lg.
 * - `centered` (forgot-password/first-login): centered card on desktop; clean full-height mobile flow.
 */
export function AuthShell({
  children,
  variant = "split",
  cardMaxWidthClassName = "max-w-md",
}: AuthShellProps) {
  const { resolvedTheme, toggleTheme } = useTheme();

  if (variant === "centered") {
    return (
      <div className="relative flex min-h-dvh flex-col bg-background text-foreground">
        <header className="flex h-16 items-center justify-between px-4 md:px-8">
          <Link href="/login" className="flex min-h-11 items-center gap-2.5 font-semibold">
            <span className="flex h-9 w-9 items-center justify-center rounded-sm bg-primary text-sm font-bold text-primary-foreground">
              K
            </span>
            <span className="text-base tracking-tight">MUJ Kite</span>
          </Link>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={resolvedTheme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            className="inline-flex h-11 w-11 items-center justify-center rounded-sm border border-border bg-surface text-muted-foreground transition-colors hover:bg-surface-muted hover:text-foreground"
          >
            {resolvedTheme === "dark" ? (
              <Sun className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Moon className="h-5 w-5" aria-hidden="true" />
            )}
          </button>
        </header>

        <main className="flex flex-1 items-start justify-center px-4 pt-4 pb-10 md:items-center md:py-10">
          <div
            className={cn(
              "w-full rounded-lg border border-border bg-surface p-5 shadow-card sm:p-7",
              cardMaxWidthClassName,
            )}
          >
            {children}
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="relative flex min-h-dvh flex-col bg-zinc-950 text-foreground lg:grid lg:grid-cols-2 lg:bg-background">
      {/* Desktop Left Split Hero */}
      <div className="relative hidden overflow-hidden lg:flex lg:flex-col lg:justify-between lg:p-10">
        <Image
          src="/images/muj-campus.webp"
          alt="Manipal University Jaipur central dome building at dusk"
          fill
          priority
          sizes="(min-width: 1024px) 50vw, 1px"
          className="object-cover object-center"
        />
        <div
          className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-black/40"
          aria-hidden="true"
        />

        <div className="relative z-10 flex items-center gap-3 text-white">
          <span className="flex h-10 w-10 items-center justify-center rounded-sm bg-primary text-base font-bold text-primary-foreground shadow-card">
            K
          </span>
          <div>
            <p className="text-base font-bold tracking-tight">MUJ Kite</p>
            <p className="text-xs text-white/80">Training & Placement Cell</p>
          </div>
        </div>

        <div className="relative z-10 max-w-md space-y-3 text-white">
          <p className="inline-flex rounded-pill bg-white/15 px-3 py-1 text-xs font-semibold backdrop-blur-sm">
            Manipal University Jaipur
          </p>
          <h2 className="text-3xl leading-10 font-bold tracking-tight">
            One portal for every placement drive, timeline, and offer.
          </h2>
          <p className="text-sm leading-6 text-white/85">
            Track eligibility transparently, apply with verified resumes, and follow every
            shortlist from test day to offer letter.
          </p>
        </div>
      </div>

      {/* Mobile Blurred Background Image */}
      <div className="fixed inset-0 -z-0 overflow-hidden lg:hidden" aria-hidden="true">
        <Image
          src="/images/muj-campus-mobile.webp"
          alt=""
          fill
          priority
          sizes="(max-width: 1023px) 100vw, 1px"
          className="scale-105 object-cover blur-[6px]"
        />
        <div className="absolute inset-0 bg-black/65" />
      </div>

      {/* Form Panel */}
      <div className="relative z-10 flex flex-1 flex-col justify-between px-4 py-5 sm:px-6 lg:bg-background lg:px-12 lg:py-8">
        <div className="flex items-center justify-between">
          <Link
            href="/login"
            className="flex min-h-11 items-center gap-2.5 font-semibold text-white lg:text-foreground"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-sm bg-primary text-sm font-bold text-primary-foreground">
              K
            </span>
            <span className="text-base tracking-tight">MUJ Kite</span>
          </Link>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={resolvedTheme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            className="inline-flex h-11 w-11 items-center justify-center rounded-sm border border-white/25 bg-black/30 text-white backdrop-blur-sm transition-colors hover:bg-black/45 lg:border-border lg:bg-surface lg:text-muted-foreground lg:hover:bg-surface-muted lg:hover:text-foreground"
          >
            {resolvedTheme === "dark" ? (
              <Sun className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Moon className="h-5 w-5" aria-hidden="true" />
            )}
          </button>
        </div>

        <main className="my-auto py-6">
          <div
            className={cn(
              "mx-auto w-full rounded-lg border border-border bg-surface p-5 shadow-elevated sm:p-7 lg:shadow-card",
              cardMaxWidthClassName,
            )}
          >
            {children}
          </div>
        </main>

        <footer className="text-center text-xs text-white/80 lg:text-muted-foreground">
          Manipal University Jaipur · Placement Cell
        </footer>
      </div>
    </div>
  );
}
