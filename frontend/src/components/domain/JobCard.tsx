"use client";

import Link from "next/link";
import { Check, MapPin } from "lucide-react";
import { motion } from "framer-motion";
import { fadeUp, interactiveHover, interactiveTap } from "@/components/motion/variants";
import { StatusBadge } from "@/components/domain/StatusBadge";
import { Badge } from "@/components/ui/badge";
import { useSupportsHover } from "@/hooks/use-media-query";
import { cn } from "@/lib/utils/cn";
import { formatRelativeDate } from "@/lib/utils/date";
import { formatCtcLpa, formatStipend } from "@/lib/utils/format";
import type { JobSummary, JobType } from "@/types/domain";

const JOB_TYPE_LABELS: Record<JobType, string> = {
  full_time: "Full-time",
  internship: "Internship",
  internship_ppo: "Intern + PPO",
};

export interface JobCardProps {
  job: JobSummary;
  selected?: boolean;
  href?: string;
  onSelect?: (job: JobSummary) => void;
}

/** Placement drive summary card used in both desktop master list and mobile route list. */
export function JobCard({ job, selected = false, href, onSelect }: JobCardProps) {
  const supportsHover = useSupportsHover();
  const initials = job.company.name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0] ?? "")
    .join("")
    .toUpperCase();

  const compensation =
    job.ctcLpa !== null ? formatCtcLpa(job.ctcLpa) : formatStipend(job.stipendMonthly);

  const inner = (
    <div
      className={cn(
        "flex flex-col gap-3 rounded-md border bg-surface p-4 shadow-card transition-colors",
        selected ? "border-primary bg-primary-soft/20" : "border-border hover:border-primary/40",
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-sm bg-primary-soft text-xs font-bold text-primary-soft-foreground">
            {initials}
          </div>
          <div className="min-w-0">
            <h3 className="truncate text-base font-semibold text-foreground">{job.title}</h3>
            <p className="truncate text-xs font-medium text-muted-foreground">
              {job.company.name}
            </p>
          </div>
        </div>
        <StatusBadge status={job.status} />
      </div>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-muted-foreground">
        <Badge variant="neutral">{JOB_TYPE_LABELS[job.jobType]}</Badge>
        <span className="inline-flex items-center gap-1">
          <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{job.location}</span>
        </span>
        <span className="font-semibold text-foreground tabular-nums">{compensation}</span>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          <StatusBadge status={job.eligibility.eligible ? "eligible" : "not_eligible"} />
          {job.applied ? (
            <span className="inline-flex items-center gap-1 rounded-pill bg-info-soft px-2 py-0.5 text-[11px] font-semibold text-info-soft-foreground">
              <Check className="h-3 w-3" aria-hidden="true" />
              <span>Applied</span>
            </span>
          ) : null}
        </div>
        <span className="text-muted-foreground tabular-nums">
          {job.status === "closed" ? "Closed" : `Closes ${formatRelativeDate(job.deadline)}`}
        </span>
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
        <Link href={href} className="block rounded-md">
          {inner}
        </Link>
      </motion.div>
    );
  }

  return (
    <motion.button
      type="button"
      variants={fadeUp}
      whileHover={supportsHover ? interactiveHover : undefined}
      whileTap={interactiveTap}
      onClick={() => onSelect?.(job)}
      aria-pressed={selected}
      className="block w-full rounded-md text-left"
    >
      {inner}
    </motion.button>
  );
}
