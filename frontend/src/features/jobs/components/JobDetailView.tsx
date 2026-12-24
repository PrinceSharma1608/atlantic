"use client";

import Link from "next/link";
import { ArrowLeft, CalendarClock, MapPin } from "lucide-react";
import { ComingSoonState } from "@/components/feedback/ComingSoonState";
import { ErrorState } from "@/components/feedback/ErrorState";
import { CardListSkeleton } from "@/components/feedback/Skeletons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { usePlacementJobsQuery } from "@/features/jobs/hooks/use-jobs";
import { isApiError } from "@/lib/api/errors";
import { capabilities } from "@/lib/config/capabilities";
import { formatDate, formatRelativeDate } from "@/lib/utils/date";
import { formatInrToLpa } from "@/lib/utils/format";

export interface JobDetailViewProps {
  jobId: number;
  showBackLink?: boolean;
}

/** Student drive detail view backed by GET /placements/jobs/ with link to /jobs/[id]/apply. */
export function JobDetailView({ jobId, showBackLink = false }: JobDetailViewProps) {
  const jobsQuery = usePlacementJobsQuery();

  if (!capabilities.placementJobs) {
    return (
      <ComingSoonState
        title="Drive details coming soon"
        description="Job drive details will be available once backend placement endpoints launch."
      />
    );
  }

  if (jobsQuery.isPending) {
    return <CardListSkeleton rows={4} />;
  }

  if (jobsQuery.isError) {
    return (
      <ErrorState
        message={
          isApiError(jobsQuery.error) ? jobsQuery.error.message : "Could not load job detail."
        }
        requestId={isApiError(jobsQuery.error) ? jobsQuery.error.requestId : undefined}
        onRetry={() => void jobsQuery.refetch()}
      />
    );
  }

  const job = jobsQuery.data.jobs.find((j) => j.jobId === jobId);
  if (!job) {
    return (
      <ErrorState
        title="Job not found"
        message="This placement drive is unavailable or still in draft."
        onRetry={() => void jobsQuery.refetch()}
      />
    );
  }

  const location =
    typeof job.jobDetails?.location === "string" ? job.jobDetails.location : "Location TBD";
  const criteria = job.eligibilityCriteria;

  const applyButton = (
    <Button asChild variant={job.isApplicationOpen ? "primary" : "outline"}>
      <Link href={`/jobs/${job.jobId}/apply`}>
        {job.isApplicationOpen ? "Check eligibility & apply" : "View application status"}
      </Link>
    </Button>
  );

  return (
    <div className="space-y-5 pb-20 lg:pb-4">
      {showBackLink ? (
        <Link
          href="/jobs"
          className="text-primary inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold hover:underline"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to all drives</span>
        </Link>
      ) : null}

      <Card className="space-y-4">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-primary text-sm font-semibold">{job.companyName}</span>
              <Badge variant={job.isApplicationOpen ? "success" : "neutral"}>
                {job.isApplicationOpen ? "Applications open" : job.status}
              </Badge>
            </div>
            <h2 className="text-foreground text-xl font-bold md:text-2xl">{job.jobTitle}</h2>
            <div className="text-muted-foreground flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{location}</span>
              </span>
              <span className="text-foreground font-semibold tabular-nums">
                {formatInrToLpa(job.ctc)}
              </span>
              {job.closesAt ? (
                <span className="inline-flex items-center gap-1 tabular-nums">
                  <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    Closes {formatDate(job.closesAt, true)} ({formatRelativeDate(job.closesAt)})
                  </span>
                </span>
              ) : null}
            </div>
          </div>

          <div className="hidden shrink-0 sm:block">{applyButton}</div>
        </div>
      </Card>

      <Card className="space-y-3">
        <h3 className="text-foreground text-sm font-semibold">Published eligibility criteria</h3>
        <div className="grid gap-2 text-xs sm:grid-cols-2">
          {Object.entries({
            ...criteria,
            requireVerifiedCgpa: criteria.requireVerifiedCgpa ?? criteria.minCgpa !== undefined,
          })
            .filter(
              ([k, v]) =>
                ![
                  "graduationBatches",
                  "minCgpa",
                  "maxActiveBacklogs",
                  "placementRule",
                  "allowUnverifiedStudents",
                ].includes(k) && v !== undefined,
            )
            .map(([k, v]) => (
              <div className="border-border rounded-sm border px-3 py-2 capitalize" key={k}>
                {k.replace(/([A-Z]|10th|12th)/g, " $1")} ·{" "}
                <strong>
                  {Array.isArray(v)
                    ? v.join(", ")
                    : typeof v === "boolean"
                      ? v
                        ? "Yes"
                        : "No"
                      : String(v)}
                </strong>
              </div>
            ))}
          {criteria.minCgpa !== undefined ? (
            <div className="border-border rounded-sm border px-3 py-2">
              Minimum CGPA: <strong>{criteria.minCgpa}</strong>
            </div>
          ) : null}
          {criteria.maxActiveBacklogs !== undefined ? (
            <div className="border-border rounded-sm border px-3 py-2">
              Max active backlogs: <strong>{criteria.maxActiveBacklogs}</strong>
            </div>
          ) : null}
          {criteria.graduationBatches && criteria.graduationBatches.length > 0 ? (
            <div className="border-border rounded-sm border px-3 py-2">
              Batches: <strong>{criteria.graduationBatches.join(", ")}</strong>
            </div>
          ) : null}
          {criteria.placementRule ? (
            <div className="border-border rounded-sm border px-3 py-2">
              Placement rule: <strong>{criteria.placementRule.type}</strong>
              {criteria.placementRule.value !== undefined
                ? ` (${criteria.placementRule.value})`
                : ""}
            </div>
          ) : null}
        </div>
        <p className="text-muted-foreground text-xs">
          {criteria.allowUnverifiedStudents
            ? "You can apply while verification is pending. Verification rules apply before shortlisting. You still need to meet the cutoffs and provide required files."
            : criteria.allowUnverifiedStudents === false || criteria.requireVerifiedProfile
              ? "A verified academic profile is required."
              : "Eligibility is checked when you open the form."}
        </p>
      </Card>

      {job.jobDescription ? (
        <Card className="space-y-2">
          <h3 className="text-foreground text-sm font-semibold">About the role</h3>
          <p className="text-muted-foreground text-sm leading-6">{job.jobDescription}</p>
        </Card>
      ) : null}

      {job.recruitmentTimeline.length > 0 ? (
        <Card className="space-y-3">
          <h3 className="text-foreground text-sm font-semibold">Recruitment timeline</h3>
          <ol className="space-y-2.5">
            {job.recruitmentTimeline.map((round, idx) => (
              <li
                key={round.roundId}
                className="border-border/80 bg-surface-muted/40 flex items-center justify-between gap-3 rounded-sm border px-3.5 py-2.5 text-sm"
              >
                <p className="text-foreground font-semibold">
                  {idx + 1}. {round.name}
                  {round.description && (
                    <span className="block text-sm font-normal">{round.description}</span>
                  )}
                </p>
                {round.date ? (
                  <Badge variant="neutral" className="tabular-nums">
                    {formatDate(round.date, round.date.includes("T"))}
                  </Badge>
                ) : null}
              </li>
            ))}
          </ol>
        </Card>
      ) : null}

      {/* Mobile sticky bar sitting above BottomNav */}
      <div className="pb-safe border-border bg-surface/95 fixed inset-x-0 bottom-14 z-30 border-t px-4 py-3 backdrop-blur-md sm:hidden">
        <div className="flex items-center justify-between gap-3">
          <Badge variant={job.isApplicationOpen ? "success" : "neutral"}>
            {job.isApplicationOpen ? "Open" : job.status}
          </Badge>
          {applyButton}
        </div>
      </div>
    </div>
  );
}
