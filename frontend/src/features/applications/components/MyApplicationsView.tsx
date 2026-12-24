"use client";

import Link from "next/link";
import { ArrowRight, BellRing, ClipboardList, Pencil } from "lucide-react";
import { EmptyState } from "@/components/feedback/EmptyState";
import { ErrorState } from "@/components/feedback/ErrorState";
import { CardListSkeleton } from "@/components/feedback/Skeletons";
import { PageHeader } from "@/components/layout/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useMyApplicationsQuery } from "@/features/applications/hooks/use-applications";
import { isApiError } from "@/lib/api/errors";
import { formatDate } from "@/lib/utils/date";
import { formatInrToLpa } from "@/lib/utils/format";

function statusVariant(status: string): "success" | "danger" | "warning" | "neutral" | "primary" {
  switch (status) {
    case "PLACED":
    case "SELECTED":
      return "success";
    case "REJECTED":
    case "WITHDRAWN":
    case "OFFER_DECLINED":
      return "danger";
    case "SHORTLISTED":
      return "primary";
    default:
      return "neutral";
  }
}

export function MyApplicationsView() {
  const appsQuery = useMyApplicationsQuery(true);

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Applications"
        description="Check your status and respond to requests from the placement cell."
      />

      {appsQuery.isPending ? (
        <CardListSkeleton rows={3} />
      ) : appsQuery.isError ? (
        <ErrorState
          message="Could not load your applications."
          requestId={isApiError(appsQuery.error) ? appsQuery.error.requestId : undefined}
          onRetry={() => void appsQuery.refetch()}
        />
      ) : (appsQuery.data?.applications.length ?? 0) === 0 ? (
        <EmptyState
          icon={ClipboardList}
          title="No applications yet"
          description="Browse active placement drives and submit your first application."
          action={{ label: "Browse jobs", href: "/jobs" }}
        />
      ) : (
        <div className="space-y-3">
          {appsQuery.data!.applications.map((app) => (
            <Card key={app.applicationId}>
              <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={`/applications/${app.jobId}`}
                      className="text-foreground text-base font-semibold hover:underline"
                    >
                      {app.companyName} · {app.jobTitle}
                    </Link>
                    <Badge variant={statusVariant(app.status)}>{app.status}</Badge>
                    {app.pendingUpdatesCount > 0 ? (
                      <Badge variant="warning" className="gap-1">
                        <BellRing className="size-3" aria-hidden="true" />
                        {app.pendingUpdatesCount} update{app.pendingUpdatesCount > 1 ? "s" : ""}{" "}
                        needed
                      </Badge>
                    ) : null}
                  </div>
                  <p className="text-xs text-[var(--fg-muted)]">
                    {app.ctc !== null ? `${formatInrToLpa(app.ctc)} · ` : ""}
                    {app.currentRound ? `Current round: ${app.currentRound.name} · ` : ""}
                    Applied {formatDate(app.appliedAt, true)}
                  </p>
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  {app.canEdit ? (
                    <Button variant="secondary" size="sm" asChild>
                      <Link href={`/applications/${app.jobId}?edit=1`}>
                        <Pencil className="size-3.5" aria-hidden="true" />
                        Edit answers
                      </Link>
                    </Button>
                  ) : null}
                  <Button variant="ghost" size="sm" asChild>
                    <Link href={`/applications/${app.jobId}`}>
                      View details
                      <ArrowRight className="size-3.5" aria-hidden="true" />
                    </Link>
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
