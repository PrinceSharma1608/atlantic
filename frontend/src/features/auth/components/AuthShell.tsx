"use client";

import Image from "next/image";
import Link from "next/link";
import { Moon, Sun } from "lucide-react";
import { Logo } from "@/components/brand/Logo";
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
      <div className="bg-background text-foreground relative flex min-h-dvh flex-col">
        <header className="flex h-16 items-center justify-between px-4 md:px-8">
          <Link href="/login" className="flex min-h-11 items-center font-semibold">
            <Logo />
          </Link>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={resolvedTheme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            className="border-border bg-surface text-muted-foreground hover:bg-surface-muted hover:text-foreground inline-flex h-11 w-11 items-center justify-center rounded-sm border transition-colors"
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
              "border-border bg-surface shadow-card w-full rounded-lg border p-5 sm:p-7",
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
    <div className="text-foreground lg:bg-background relative flex min-h-dvh flex-col bg-zinc-950 lg:grid lg:grid-cols-2">
      {/* Desktop Left Split Hero */}
      <div className="relative hidden overflow-hidden lg:flex lg:flex-col lg:justify-between lg:p-10">
        <Image
          src="/images/muj-dome.webp"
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

        <div className="relative z-10 text-white">
          <Logo
            size="lg"
            subtitle="Training & Placement Cell"
            wordmarkClassName="text-base text-white"
            subtitleClassName="text-white/80"
          />
        </div>

        <div className="relative z-10 max-w-md space-y-3 text-white">
          <h2 className="text-3xl leading-10 font-bold tracking-tight">
            Manipal University Jaipur
          </h2>
        </div>
      </div>

      {/* Mobile Blurred Background Image */}
      <div className="fixed inset-0 -z-0 overflow-hidden lg:hidden" aria-hidden="true">
        <Image
          src="/images/muj-dome-mobile.webp"
          alt=""
          fill
          priority
          sizes="(max-width: 1023px) 100vw, 1px"
          className="scale-105 object-cover blur-[6px]"
        />
        <div className="absolute inset-0 bg-black/65" />
      </div>

      {/* Form Panel */}
      <div className="lg:bg-background relative z-10 flex flex-1 flex-col justify-between px-4 py-5 sm:px-6 lg:px-12 lg:py-8">
        <div className="flex items-center justify-between">
          <Link
            href="/login"
            className="lg:text-foreground flex min-h-11 items-center font-semibold text-white"
          >
            <Logo wordmarkClassName="text-white lg:text-foreground" />
          </Link>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={resolvedTheme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            className="lg:border-border lg:bg-surface lg:text-muted-foreground lg:hover:bg-surface-muted lg:hover:text-foreground inline-flex h-11 w-11 items-center justify-center rounded-sm border border-white/25 bg-black/30 text-white backdrop-blur-sm transition-colors hover:bg-black/45"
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
              "border-border bg-surface shadow-elevated lg:shadow-card mx-auto w-full rounded-lg border p-5 sm:p-7",
              cardMaxWidthClassName,
            )}
          >
            {children}
          </div>
        </main>

        <footer className="lg:text-muted-foreground text-center text-xs text-white/80">
          Manipal University Jaipur · Placement Cell
        </footer>
      </div>
    </div>
  );
}
