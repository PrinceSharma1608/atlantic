"use client";

import { memo, useCallback, useContext } from "react";
import Link from "next/link";
import { QueryClientContext } from "@tanstack/react-query";
import { MapPin } from "lucide-react";
import { m } from "framer-motion";
import { fadeUp, interactiveHover, interactiveTap } from "@/components/motion/variants";
import { Badge } from "@/components/ui/badge";
import { useSupportsHover } from "@/hooks/use-media-query";
import { apiFetch } from "@/lib/api/client";
import { qk } from "@/lib/api/queryKeys";
import { API_ROUTES } from "@/lib/api/routes";
import { capabilities } from "@/lib/config/capabilities";
import { cn } from "@/lib/utils/cn";
import { formatRelativeDate } from "@/lib/utils/date";
import { formatInrToLpa } from "@/lib/utils/format";
import type { PlacementJob } from "@/types/domain";

export interface JobCardProps {
  job: PlacementJob;
  selected?: boolean;
  href?: string;
  onSelect?: (job: PlacementJob) => void;
}

/** Student job card backed by Sprint 03 GET /placements/jobs/ (uses `isApplicationOpen` rather than fake eligibility). */
export const JobCard = memo(function JobCard({ job, selected = false, href, onSelect }: JobCardProps) {
  const supportsHover = useSupportsHover();
  const queryClient = useContext(QueryClientContext);

  const prefetchJob = useCallback(() => {
    if (!queryClient || !capabilities.placementApply) return;
    void queryClient.prefetchQuery({
      queryKey: qk.placements.apply(job.jobId),
      queryFn: ({ signal }) => apiFetch(API_ROUTES.placements.apply(job.jobId), { signal }),
      staleTime: 45_000,
    });
  }, [job.jobId, queryClient]);
  const initials = job.companyName
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0] ?? "")
    .join("")
    .toUpperCase();

  const location =
    typeof job.jobDetails?.location === "string" && job.jobDetails.location.trim()
      ? job.jobDetails.location
      : "Location TBD";
  const employmentType =
    typeof job.jobDetails?.employmentType === "string" && job.jobDetails.employmentType.trim()
      ? job.jobDetails.employmentType
      : typeof job.jobDetails?.employment_type === "string"
        ? job.jobDetails.employment_type
        : "Placement Drive";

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
            <h3 className="truncate text-base font-semibold text-foreground">{job.jobTitle}</h3>
            <p className="truncate text-xs font-medium text-muted-foreground">{job.companyName}</p>
          </div>
        </div>
        <Badge variant={job.isApplicationOpen ? "success" : "neutral"}>
          {job.isApplicationOpen ? "Open" : job.status}
        </Badge>
      </div>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-muted-foreground">
        <Badge variant="neutral">{employmentType}</Badge>
        <span className="inline-flex items-center gap-1">
          <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{location}</span>
        </span>
        <span className="font-semibold text-foreground tabular-nums">
          {formatInrToLpa(job.ctc)}
        </span>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-2.5 text-xs">
        <span className="text-muted-foreground">
          {job.recruitmentTimeline.length} round{job.recruitmentTimeline.length === 1 ? "" : "s"}
        </span>
        <span className="text-muted-foreground tabular-nums">
          {job.closesAt
            ? job.isApplicationOpen
              ? `Closes ${formatRelativeDate(job.closesAt)}`
              : `Closed ${formatRelativeDate(job.closesAt)}`
            : job.status}
        </span>
      </div>
    </div>
  );

  if (href) {
    return (
      <m.div
        variants={fadeUp}
        whileHover={supportsHover ? interactiveHover : undefined}
        whileTap={interactiveTap}
      >
        <Link href={href} onMouseEnter={prefetchJob} onFocus={prefetchJob} className="block rounded-md">
          {inner}
        </Link>
      </m.div>
    );
  }

  return (
    <m.div
      variants={fadeUp}
      whileHover={supportsHover ? interactiveHover : undefined}
      whileTap={interactiveTap}
    >
      <button
        type="button"
        onMouseEnter={prefetchJob}
        onFocus={prefetchJob}
        onClick={() => onSelect?.(job)}
        className="block w-full rounded-md text-left"
      >
        {inner}
      </button>
    </m.div>
  );
});
