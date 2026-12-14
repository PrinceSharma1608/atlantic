"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronDown, ChevronUp, FileCheck2 } from "lucide-react";
import { Pagination } from "@/components/data/Pagination";
import { ResponsiveTable, type ResponsiveColumn } from "@/components/data/ResponsiveTable";
import { StageTimeline } from "@/components/domain/StageTimeline";
import { StatusBadge } from "@/components/domain/StatusBadge";
import { ComingSoonState } from "@/components/feedback/ComingSoonState";
import { EmptyState } from "@/components/feedback/EmptyState";
import { capabilities } from "@/lib/config/capabilities";
import { ErrorState } from "@/components/feedback/ErrorState";
import { toast } from "@/components/feedback/toaster";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { ResponsiveDialog } from "@/components/ui/ResponsiveDialog";
import {
  useApplicationsQuery,
  useWithdrawApplicationMutation,
} from "@/features/applications/hooks/use-applications";
import { useMediaQuery } from "@/hooks/use-media-query";
import { isApiError } from "@/lib/api/errors";
import { PAGE_SIZE } from "@/lib/config/constants";
import { formatDate } from "@/lib/utils/date";
import type { Application } from "@/types/domain";

const WITHDRAWABLE_STATUSES = new Set<Application["status"]>([
  "applied",
  "shortlisted",
  "in_process",
]);

/** Student applications list with expandable stage timeline and withdrawal confirmation. */
export function ApplicationsView() {
  const isDesktop = useMediaQuery("(min-width: 768px)", true);
  const [page, setPage] = useState(1);
  const [expandedIds, setExpandedIds] = useState<Set<string | number>>(() => new Set([1]));
  const [detailApp, setDetailApp] = useState<Application | null>(null);
  const [withdrawTarget, setWithdrawTarget] = useState<Application | null>(null);

  const applications = useApplicationsQuery(page);
  const withdrawMutation = useWithdrawApplicationMutation();

  if (!capabilities.mockModules) {
    return (
      <div className="space-y-6">
        <PageHeader title="Applications" description="Track your placement applications" />
        <ComingSoonState
          title="Applications are coming soon"
          description="Application tracking will appear here once placement drives launch on the server."
        />
      </div>
    );
  }

  const toggleExpand = (id: number) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleConfirmWithdraw = async () => {
    if (!withdrawTarget) return;
    try {
      await withdrawMutation.mutateAsync(withdrawTarget.id);
      toast.success(
        "Application withdrawn",
        `${withdrawTarget.job.company.name} · ${withdrawTarget.job.title}`,
      );
      setWithdrawTarget(null);
      setDetailApp(null);
    } catch (error) {
      toast.error("Could not withdraw application", {
        description: isApiError(error) ? error.message : undefined,
        requestId: isApiError(error) ? error.requestId : undefined,
      });
    }
  };

  const columns: ResponsiveColumn<Application>[] = [
    {
      key: "role",
      header: "Company & Role",
      cell: (row) => (
        <div className="min-w-0">
          <p className="font-semibold text-foreground">{row.job.company.name}</p>
          <p className="text-xs text-muted-foreground">{row.job.title}</p>
        </div>
      ),
    },
    {
      key: "appliedAt",
      header: "Applied",
      cell: (row) => <span className="text-xs tabular-nums">{formatDate(row.appliedAt)}</span>,
    },
    {
      key: "status",
      header: "Status",
      cell: (row) => <StatusBadge status={row.status} />,
    },
    {
      key: "currentStage",
      header: "Current stage",
      cell: (row) => (
        <span className="text-xs font-medium text-foreground">
          {row.currentStage ?? "—"}
        </span>
      ),
    },
    {
      key: "nextDate",
      header: "Next date",
      cell: (row) => {
        const scheduled = row.stages.find((s) => s.status === "scheduled" && s.scheduledAt);
        return (
          <span className="text-xs text-muted-foreground tabular-nums">
            {scheduled?.scheduledAt ? formatDate(scheduled.scheduledAt) : "—"}
          </span>
        );
      },
    },
    {
      key: "actions",
      header: "Actions",
      mobileLabel: null,
      cell: (row) => {
        const isExpanded = expandedIds.has(row.id);
        const canWithdraw = WITHDRAWABLE_STATUSES.has(row.status);
        return (
          <div className="flex items-center justify-end gap-2">
            <Button
              type="button"
              size="sm"
              variant="ghost"
              aria-expanded={isExpanded}
              onClick={(e) => {
                e.stopPropagation();
                toggleExpand(row.id);
              }}
            >
              <span>Timeline</span>
              {isExpanded ? (
                <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </Button>
            {canWithdraw ? (
              <Button
                type="button"
                size="sm"
                variant="danger-soft"
                onClick={(e) => {
                  e.stopPropagation();
                  setWithdrawTarget(row);
                }}
              >
                Withdraw
              </Button>
            ) : null}
          </div>
        );
      },
    },
  ];

  const rows = applications.data?.results ?? [];
  const totalCount = applications.data?.count ?? 0;

  return (
    <div className="space-y-5">
      <PageHeader
        title="My Applications"
        description={
          applications.data
            ? `${totalCount} total ${totalCount === 1 ? "application" : "applications"} tracked.`
            : "Track every round from application to offer."
        }
        actions={
          <Button asChild variant="secondary">
            <Link href="/jobs">Browse drives</Link>
          </Button>
        }
      />

      {applications.isError ? (
        <ErrorState
          message={
            isApiError(applications.error)
              ? applications.error.message
              : "Could not load applications."
          }
          requestId={isApiError(applications.error) ? applications.error.requestId : undefined}
          onRetry={() => void applications.refetch()}
        />
      ) : (
        <>
          <ResponsiveTable
            columns={columns}
            data={rows}
            keyExtractor={(row) => row.id}
            loading={applications.isPending}
            expandedKeys={expandedIds}
            onRowClick={(row) => {
              if (isDesktop) {
                toggleExpand(row.id);
              } else {
                setDetailApp(row);
              }
            }}
            renderExpandedRow={(row) => (
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                    Selection Timeline
                  </p>
                  <Link
                    href={`/jobs/${row.job.id}`}
                    className="text-xs font-semibold text-primary hover:underline"
                  >
                    View job details
                  </Link>
                </div>
                <StageTimeline stages={row.stages} />
              </div>
            )}
            caption="Your placement applications"
            emptyState={
              <EmptyState
                icon={FileCheck2}
                title="No applications yet"
                description="Browse open placement drives and apply with your primary resume."
                action={{ label: "Browse drives", href: "/jobs" }}
              />
            }
          />

          <Pagination
            page={page}
            totalCount={totalCount}
            pageSize={PAGE_SIZE}
            onPageChange={setPage}
          />
        </>
      )}

      <ResponsiveDialog
        open={Boolean(detailApp)}
        onOpenChange={(open) => {
          if (!open) setDetailApp(null);
        }}
        title={detailApp ? `${detailApp.job.company.name} · ${detailApp.job.title}` : "Application"}
        description={detailApp ? `Applied on ${formatDate(detailApp.appliedAt)}` : undefined}
        footer={
          detailApp ? (
            <>
              <Button asChild variant="secondary">
                <Link href={`/jobs/${detailApp.job.id}`}>View job details</Link>
              </Button>
              {WITHDRAWABLE_STATUSES.has(detailApp.status) ? (
                <Button
                  type="button"
                  variant="danger"
                  onClick={() => setWithdrawTarget(detailApp)}
                >
                  Withdraw application
                </Button>
              ) : null}
            </>
          ) : null
        }
      >
        {detailApp ? <StageTimeline stages={detailApp.stages} orientation="vertical" /> : null}
      </ResponsiveDialog>

      <ConfirmDialog
        open={Boolean(withdrawTarget)}
        onOpenChange={(open) => {
          if (!open) setWithdrawTarget(null);
        }}
        title="Withdraw application?"
        description={
          withdrawTarget
            ? `Withdraw from ${withdrawTarget.job.company.name} (${withdrawTarget.job.title})?`
            : "Confirm withdrawal"
        }
        confirmLabel="Withdraw"
        variant="danger"
        loading={withdrawMutation.isPending}
        onConfirm={() => void handleConfirmWithdraw()}
      />
    </div>
  );
}
