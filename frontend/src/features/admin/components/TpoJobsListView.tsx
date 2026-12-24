"use client";
import { useTpoManageJobDetailQuery } from "@/features/tpo/hooks/use-tpo-admin";
import { localDate } from "@/features/tpo/components/Controls";

import { useState } from "react";
import Link from "next/link";
import { Briefcase, Plus, Trash2, Users } from "lucide-react";
import { EmptyState } from "@/components/feedback/EmptyState";
import { ErrorState } from "@/components/feedback/ErrorState";
import { CardListSkeleton } from "@/components/feedback/Skeletons";
import { toast } from "@/components/feedback/toaster";
import { PageHeader } from "@/components/layout/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ResponsiveDialog } from "@/components/ui/ResponsiveDialog";
import {
  useDeleteTpoDraftMutation,
  useManageTpoJobMutation,
  useTpoJobsQuery,
} from "@/features/admin/hooks/use-tpo-jobs";
import { isApiError } from "@/lib/api/errors";
import { formatDate } from "@/lib/utils/date";
import type { JobPostingStatus, TpoJobSummary } from "@/types/domain";

const STATUS_BADGE_VARIANT: Record<JobPostingStatus, "neutral" | "success" | "warning" | "info"> = {
  DRAFT: "neutral",
  PUBLISHED: "success",
  CLOSED: "warning",
  COMPLETED: "info",
};

function QuickJobActions({ job }: { job: TpoJobSummary }) {
  const manageMutation = useManageTpoJobMutation(job.jobId);
  const deleteMutation = useDeleteTpoDraftMutation();
  const [publishOpen, setPublishOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const detail = useTpoManageJobDetailQuery(job.jobId, publishOpen);
  const [openValue, setOpensAt] = useState<string>();
  const opensAt = openValue ?? localDate(detail.data?.opensAt);
  const [closeValue, setClosesAt] = useState<string>();
  const closesAt = closeValue ?? localDate(detail.data?.closesAt);

  const handleTransition = async (status: JobPostingStatus, withDates = false) => {
    try {
      await manageMutation.mutateAsync({
        status,
        ...(withDates
          ? {
              opensAt: new Date(opensAt).toISOString(),
              closesAt: new Date(closesAt).toISOString(),
            }
          : {}),
      });
      toast.success(`Job ${status.toLowerCase()}`);
      setPublishOpen(false);
    } catch (error) {
      toast.error(isApiError(error) ? error.message : "Could not update job status");
    }
  };

  const handleDelete = async () => {
    try {
      await deleteMutation.mutateAsync(job.jobId);
      toast.success("Draft deleted");
      setDeleteOpen(false);
    } catch (error) {
      toast.error(isApiError(error) ? error.message : "Could not delete draft");
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button asChild size="sm" variant="outline">
        <Link href={`/admin/jobs/${job.jobId}`}>
          <Users className="size-3.5" aria-hidden="true" />
          <span>Applicants &amp; Manage</span>
        </Link>
      </Button>

      {job.status === "DRAFT" ? (
        <Button size="sm" onClick={() => setPublishOpen(true)} loading={manageMutation.isPending}>
          Publish
        </Button>
      ) : null}

      {job.status === "PUBLISHED" ? (
        <Button
          size="sm"
          variant="outline"
          onClick={() => void handleTransition("CLOSED")}
          loading={manageMutation.isPending}
        >
          Close
        </Button>
      ) : null}

      {job.status === "CLOSED" ? (
        <>
          <Button size="sm" variant="outline" onClick={() => setPublishOpen(true)}>
            Reopen
          </Button>
        </>
      ) : null}

      {job.status === "DRAFT" && job.totalApplications === 0 ? (
        <Button
          size="sm"
          variant="ghost"
          className="text-danger hover:bg-danger/10"
          onClick={() => setDeleteOpen(true)}
        >
          <Trash2 className="size-4" aria-hidden="true" />
          <span>Delete</span>
        </Button>
      ) : null}

      <ResponsiveDialog
        open={publishOpen}
        onOpenChange={setPublishOpen}
        title={job.status === "CLOSED" ? "Reopen placement drive" : "Publish placement drive"}
        description="Provide opening and future closing timestamps."
      >
        <div className="space-y-4">
          <div className="space-y-1">
            <Label htmlFor={`opens-${job.jobId}`}>Opens at</Label>
            <Input
              id={`opens-${job.jobId}`}
              type="datetime-local"
              value={opensAt}
              onChange={(e) => setOpensAt(e.target.value)}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor={`closes-${job.jobId}`}>Closes at (must be future)</Label>
            <Input
              id={`closes-${job.jobId}`}
              type="datetime-local"
              value={closesAt}
              onChange={(e) => setClosesAt(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setPublishOpen(false)}>
              Cancel
            </Button>
            <Button
              type="button"
              loading={manageMutation.isPending}
              disabled={!opensAt || !closesAt || opensAt >= closesAt}
              onClick={() => void handleTransition("PUBLISHED", true)}
            >
              Confirm publish
            </Button>
          </div>
        </div>
      </ResponsiveDialog>

      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title="Delete draft job?"
        description={`Permanently remove "${job.companyName} · ${job.jobTitle}"?`}
        confirmLabel="Delete draft"
        variant="danger"
        loading={deleteMutation.isPending}
        onConfirm={() => void handleDelete()}
      />
    </div>
  );
}

/** TPO Jobs management list backed by GET /tpo/jobs/. */
export function TpoJobsListView() {
  const jobsQuery = useTpoJobsQuery();

  return (
    <div className="space-y-6">
      <PageHeader
        title="Job Postings"
        description="Create drives, publish deadlines, and manage applicants"
        actions={
          <Button asChild>
            <Link href="/admin/jobs/new">
              <Plus className="size-4" aria-hidden="true" />
              <span>Create job</span>
            </Link>
          </Button>
        }
      />

      {jobsQuery.isPending ? (
        <CardListSkeleton rows={3} />
      ) : jobsQuery.isError ? (
        <ErrorState
          message={
            isApiError(jobsQuery.error) ? jobsQuery.error.message : "Could not load TPO jobs."
          }
          requestId={isApiError(jobsQuery.error) ? jobsQuery.error.requestId : undefined}
          onRetry={() => void jobsQuery.refetch()}
        />
      ) : jobsQuery.data.jobs.length === 0 ? (
        <EmptyState
          icon={Briefcase}
          title="No job postings yet"
          description="Create your first placement drive to configure eligibility and custom questions."
          action={{ label: "Create job", href: "/admin/jobs/new" }}
        />
      ) : (
        <div className="space-y-3">
          {jobsQuery.data.jobs.map((job) => (
            <Card key={job.jobId} className="p-4 sm:p-5">
              <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-foreground text-base font-semibold">
                      {job.companyName} · {job.jobTitle}
                    </h2>
                    <Badge variant={STATUS_BADGE_VARIANT[job.status]}>{job.status}</Badge>
                  </div>
                  <p className="text-muted-foreground text-xs tabular-nums">
                    Created by {job.createdBy} · {formatDate(job.createdAt)} ·{" "}
                    <strong>{job.totalApplications}</strong> total applications
                  </p>
                </div>

                <QuickJobActions job={job} />
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
