"use client";

import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { motion } from "framer-motion";
import { fadeUp, interactiveHover, interactiveTap } from "@/components/motion/variants";
import { useSupportsHover } from "@/hooks/use-media-query";
import { cn } from "@/lib/utils/cn";

export interface StatCardProps {
  label: string;
  value: string | number;
  icon: LucideIcon;
  hint?: string;
  href?: string;
  tone?: "primary" | "success" | "warning" | "info";
  className?: string;
}

const toneClasses: Record<NonNullable<StatCardProps["tone"]>, string> = {
  primary: "bg-primary-soft text-primary-soft-foreground",
  success: "bg-success-soft text-success-soft-foreground",
  warning: "bg-warning-soft text-warning-soft-foreground",
  info: "bg-info-soft text-info-soft-foreground",
};

/** Metric card with tabular numerals and optional link navigation. */
export function StatCard({
  label,
  value,
  icon: Icon,
  hint,
  href,
  tone = "primary",
  className,
}: StatCardProps) {
  const supportsHover = useSupportsHover();

  const content = (
    <div
      className={cn(
        "flex h-full flex-col justify-between gap-3 rounded-md border border-border bg-surface p-4 shadow-card transition-colors md:p-5",
        href ? "hover:border-primary/40" : "",
        className,
      )}
    >
      <div className="flex items-center justify-between gap-3">
        <span className="text-xs font-medium text-muted-foreground sm:text-sm">{label}</span>
        <span
          className={cn(
            "inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-sm",
            toneClasses[tone],
          )}
        >
          <Icon className="h-4.5 w-4.5" strokeWidth={1.75} aria-hidden="true" />
        </span>
      </div>
      <div>
        <p className="text-2xl leading-8 font-bold tracking-tight text-foreground tabular-nums md:text-[28px]">
          {value}
        </p>
        {hint ? <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p> : null}
      </div>
    </div>
  );

  if (href) {
    return (
      <motion.div
        variants={fadeUp}
        whileHover={supportsHover ? interactiveHover : undefined}
        whileTap={interactiveTap}
      >
        <Link href={href} className="block h-full rounded-md">
          {content}
        </Link>
      </motion.div>
    );
  }

  return <motion.div variants={fadeUp}>{content}</motion.div>;
}
