"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, CalendarClock, CheckCircle2, MapPin } from "lucide-react";
import { EligibilityPanel } from "@/components/domain/EligibilityPanel";
import { StatusBadge } from "@/components/domain/StatusBadge";
import { ComingSoonState } from "@/components/feedback/ComingSoonState";
import { ErrorState } from "@/components/feedback/ErrorState";
import { capabilities } from "@/lib/config/capabilities";
import { CardListSkeleton } from "@/components/feedback/Skeletons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useJobDetailQuery } from "@/features/jobs/hooks/use-jobs";
import { useAcademicDetailsQuery, useQualificationsQuery } from "@/features/profile/hooks/use-profile";
import { isApiError } from "@/lib/api/errors";
import { formatDate, formatRelativeDate } from "@/lib/utils/date";
import { formatCtcLpa, formatStipend } from "@/lib/utils/format";
import { ApplyDialog } from "./ApplyDialog";

export interface JobDetailViewProps {
  jobId: number;
  showBackLink?: boolean;
}

/** Full drive detail panel shared by desktop right pane and mobile `/jobs/[id]` route. */
export function JobDetailView({ jobId, showBackLink = false }: JobDetailViewProps) {
  const jobQuery = useJobDetailQuery(jobId);
  const academicsQuery = useAcademicDetailsQuery();
  const qualsQuery = useQualificationsQuery();
  const [applyOpen, setApplyOpen] = useState(false);

  if (!capabilities.mockModules) {
    return (
      <ComingSoonState
        title="Drive details coming soon"
        description="Job drive details will be available once backend placement drive tables launch."
      />
    );
  }

  if (jobQuery.isPending) {
    return <CardListSkeleton rows={4} />;
  }

  if (jobQuery.isError) {
    return (
      <ErrorState
        message={isApiError(jobQuery.error) ? jobQuery.error.message : "Could not load job detail."}
        requestId={isApiError(jobQuery.error) ? jobQuery.error.requestId : undefined}
        onRetry={() => void jobQuery.refetch()}
      />
    );
  }

  const job = jobQuery.data;
  const canApply = job.status === "open" && job.eligibility.eligible && !job.applied;
  const compensation =
    job.ctcLpa !== null ? formatCtcLpa(job.ctcLpa) : formatStipend(job.stipendMonthly);

  const actionControl = job.applied ? (
    <Button asChild variant="secondary">
      <Link href="/applications">
        <CheckCircle2 className="h-4 w-4 text-success" aria-hidden="true" />
        <span>Applied · View status</span>
      </Link>
    </Button>
  ) : (
    <Button type="button" disabled={!canApply} onClick={() => setApplyOpen(true)}>
      {job.status !== "open"
        ? "Applications closed"
        : !job.eligibility.eligible
          ? "Not eligible"
          : "Apply now"}
    </Button>
  );

  return (
    <div className="space-y-5 pb-20 lg:pb-4">
      {showBackLink ? (
        <Link
          href="/jobs"
          className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-primary hover:underline"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to all drives</span>
        </Link>
      ) : null}

      <Card className="space-y-4">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-semibold text-primary">{job.company.name}</span>
              <StatusBadge status={job.status} />
            </div>
            <h2 className="text-xl font-bold text-foreground md:text-2xl">{job.title}</h2>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{job.location}</span>
              </span>
              <span className="font-semibold text-foreground tabular-nums">{compensation}</span>
              <span className="inline-flex items-center gap-1 tabular-nums">
                <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  Deadline {formatDate(job.deadline, true)} ({formatRelativeDate(job.deadline)})
                </span>
              </span>
            </div>
          </div>

          <div className="hidden shrink-0 sm:block">{actionControl}</div>
        </div>
      </Card>

      <EligibilityPanel
        eligibility={job.eligibility}
        rules={job.eligibilityRules}
        academics={academicsQuery.data}
        qualifications={qualsQuery.data}
      />

      <Card className="space-y-2">
        <h3 className="text-sm font-semibold text-foreground">About the role</h3>
        <p className="text-sm leading-6 text-muted-foreground">{job.description}</p>
      </Card>

      <Card className="space-y-3">
        <h3 className="text-sm font-semibold text-foreground">Selection rounds</h3>
        <ol className="space-y-2.5">
          {job.rounds.map((round, idx) => (
            <li
              key={round.name}
              className="flex items-start justify-between gap-3 rounded-sm border border-border/80 bg-surface-muted/40 px-3.5 py-2.5 text-sm"
            >
              <div>
                <p className="font-semibold text-foreground">
                  {idx + 1}. {round.name}
                </p>
                {round.description ? (
                  <p className="text-xs text-muted-foreground">{round.description}</p>
                ) : null}
              </div>
              {round.scheduledAt ? (
                <Badge variant="neutral" className="tabular-nums">
                  {formatDate(round.scheduledAt)}
                </Badge>
              ) : null}
            </li>
          ))}
        </ol>
      </Card>

      {job.questions.length > 0 ? (
        <Card className="space-y-2">
          <h3 className="text-sm font-semibold text-foreground">Questions asked on apply</h3>
          <ul className="list-disc space-y-1 pl-5 text-xs text-muted-foreground">
            {job.questions.map((q) => (
              <li key={q.id}>
                {q.label} {q.required ? "(Required)" : "(Optional)"}
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      {/* Mobile sticky Apply bar sitting above BottomNav */}
      <div className="pb-safe fixed inset-x-0 bottom-14 z-30 border-t border-border bg-surface/95 px-4 py-3 backdrop-blur-md sm:hidden">
        <div className="flex items-center justify-between gap-3">
          <StatusBadge status={job.eligibility.eligible ? "eligible" : "not_eligible"} />
          <div className="[&>*]:w-full">{actionControl}</div>
        </div>
      </div>

      <ApplyDialog job={job} open={applyOpen} onOpenChange={setApplyOpen} />
    </div>
  );
}
