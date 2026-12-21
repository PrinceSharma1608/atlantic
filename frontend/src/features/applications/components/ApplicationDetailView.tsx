"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, BellRing, CheckCircle2, Pencil, Trash2 } from "lucide-react";
import { ErrorState } from "@/components/feedback/ErrorState";
import { CardListSkeleton } from "@/components/feedback/Skeletons";
import { toast } from "@/components/feedback/toaster";
import { PageHeader } from "@/components/layout/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import {
  buildApplicationDeclineOfferPayload,
  buildApplicationEditPayload,
  buildApplicationWithdrawPayload,
  useApplicationUpdatesQuery,
  useMyApplicationDetailQuery,
  usePatchMyApplicationMutation,
  useSubmitApplicationUpdateMutation,
} from "@/features/applications/hooks/use-applications";
import { DynamicApplicationForm } from "@/features/jobs/components/DynamicApplicationForm";
import { isApiError } from "@/lib/api/errors";
import { formatDate } from "@/lib/utils/date";
import { formatInrToLpa } from "@/lib/utils/format";
import type { ApplicationFieldConfig } from "@/types/domain";

export interface ApplicationDetailViewProps {
  jobId: number;
}

export function ApplicationDetailView({ jobId }: ApplicationDetailViewProps) {
  const detailQuery = useMyApplicationDetailQuery(jobId, true);
  const updatesQuery = useApplicationUpdatesQuery(jobId, true);
  const patchMutation = usePatchMyApplicationMutation(jobId);
  const submitUpdateMutation = useSubmitApplicationUpdateMutation(jobId);

  const [isEditing, setIsEditing] = useState(false);
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [declineOpen, setDeclineOpen] = useState(false);

  if (detailQuery.isPending) {
    return (
      <div className="space-y-6">
        <PageHeader title="Application Details" />
        <CardListSkeleton rows={3} />
      </div>
    );
  }

  if (detailQuery.isError || !detailQuery.data) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Application Details"
          actions={
            <Button variant="ghost" asChild>
              <Link href="/applications">
                <ArrowLeft className="size-4" aria-hidden="true" />
                Back to applications
              </Link>
            </Button>
          }
        />
        <ErrorState
          message="Could not load application details."
          requestId={isApiError(detailQuery.error) ? detailQuery.error.requestId : undefined}
          onRetry={() => void detailQuery.refetch()}
        />
      </div>
    );
  }

  const detail = detailQuery.data;
  const pendingUpdates = updatesQuery.data?.updates ?? [];

  const editableFields: ApplicationFieldConfig[] = detail.applicationFields.map((f) => ({
    ...f,
    value: (f.source === "biodata"
      ? f.value
      : detail.answers[f.id] !== undefined
        ? detail.answers[f.id]
        : f.value) as ApplicationFieldConfig["value"],
  }));

  const handleSaveEdit = async (answers: Record<string, unknown>) => {
    try {
      await patchMutation.mutateAsync(buildApplicationEditPayload(answers));
      toast.success("Application updated", "Your edited answers have been saved.");
      setIsEditing(false);
    } catch (error) {
      toast.error("Could not update application", {
        description: isApiError(error) ? error.message : undefined,
        requestId: isApiError(error) ? error.requestId : undefined,
      });
    }
  };

  const handleConfirmWithdraw = async () => {
    try {
      await patchMutation.mutateAsync(buildApplicationWithdrawPayload());
      toast.success("Application withdrawn", `${detail.companyName} · ${detail.jobTitle}`);
      setWithdrawOpen(false);
    } catch (error) {
      toast.error("Could not withdraw application", {
        description: isApiError(error) ? error.message : undefined,
        requestId: isApiError(error) ? error.requestId : undefined,
      });
    }
  };

  const handleConfirmDeclineOffer = async () => {
    try {
      await patchMutation.mutateAsync(buildApplicationDeclineOfferPayload());
      toast.success("Offer declined", `${detail.companyName} · ${detail.jobTitle}`);
      setDeclineOpen(false);
    } catch (error) {
      toast.error("Could not decline offer", {
        description: isApiError(error) ? error.message : undefined,
        requestId: isApiError(error) ? error.requestId : undefined,
      });
    }
  };

  const handleAnswerUpdate = async (updateId: string, answers: Record<string, unknown>) => {
    try {
      await submitUpdateMutation.mutateAsync({ updateId, answers });
      toast.success("Update submitted", "Additional details recorded for the Placement Cell.");
    } catch (error) {
      toast.error("Could not submit update", {
        description: isApiError(error) ? error.message : undefined,
        requestId: isApiError(error) ? error.requestId : undefined,
      });
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={`${detail.companyName} · ${detail.jobTitle}`}
        description={`${detail.ctc !== null ? `${formatInrToLpa(detail.ctc)} · ` : ""}Applied ${formatDate(detail.appliedAt, true)}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="ghost" asChild>
              <Link href="/applications">
                <ArrowLeft className="size-4" aria-hidden="true" />
                Back
              </Link>
            </Button>
            {detail.canEdit && !isEditing ? (
              <Button variant="secondary" onClick={() => setIsEditing(true)}>
                <Pencil className="size-4" aria-hidden="true" />
                Edit application
              </Button>
            ) : null}
            {detail.canWithdraw ? (
              <Button variant="danger" onClick={() => setWithdrawOpen(true)}>
                <Trash2 className="size-4" aria-hidden="true" />
                Withdraw
              </Button>
            ) : null}
            {detail.canDeclineOffer ? (
              <Button variant="danger" onClick={() => setDeclineOpen(true)}>
                Decline offer
              </Button>
            ) : null}
          </div>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <Badge variant="primary">Status: {detail.status}</Badge>
        {detail.currentRound ? (
          <Badge variant="neutral">Current round: {detail.currentRound.name}</Badge>
        ) : null}
        {detail.editAllowed && detail.editClosesAt ? (
          <Badge variant="warning">Edit window closes {formatDate(detail.editClosesAt, true)}</Badge>
        ) : null}
      </div>

      {/* Pending TPO Update Prompts */}
      {pendingUpdates.length > 0 ? (
        <div className="space-y-4">
          {pendingUpdates.map((upd) => (
            <Card key={upd.updateId} className="border-warning/40 bg-warning-soft/15">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <BellRing className="size-4 text-warning" aria-hidden="true" />
                  Additional information requested
                </CardTitle>
                <CardDescription>
                  Requested on {formatDate(upd.createdAt, true)} · Update ID {upd.updateId}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <DynamicApplicationForm
                  fields={upd.fields}
                  canApply
                  submitLabel="Submit requested info"
                  submitting={submitUpdateMutation.isPending}
                  onSubmitAnswers={(answers) => handleAnswerUpdate(upd.updateId, answers)}
                />
              </CardContent>
            </Card>
          ))}
        </div>
      ) : null}

      {/* Edit Mode vs Read-Only Submitted Answers */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2">
          <div>
            <CardTitle>{isEditing ? "Edit application answers" : "Submitted answers"}</CardTitle>
            <CardDescription>
              {isEditing
                ? "Biodata fields stay locked. Update custom answers below."
                : "Answers recorded with your application."}
            </CardDescription>
          </div>
          {isEditing ? (
            <Button variant="ghost" size="sm" onClick={() => setIsEditing(false)}>
              Cancel
            </Button>
          ) : null}
        </CardHeader>
        <CardContent>
          {isEditing ? (
            <DynamicApplicationForm
              fields={editableFields}
              canApply
              submitLabel="Save changes"
              submitting={patchMutation.isPending}
              onSubmitAnswers={handleSaveEdit}
            />
          ) : Object.keys(detail.answers).length === 0 ? (
            <p className="text-sm text-[var(--fg-muted)]">No custom answers recorded.</p>
          ) : (
            <dl className="grid gap-3 sm:grid-cols-2">
              {Object.entries(detail.answers).map(([k, v]) => (
                <div key={k} className="rounded-[var(--radius-md)] border border-[var(--border)] p-3">
                  <dt className="text-xs font-medium text-[var(--fg-muted)]">{k}</dt>
                  <dd className="mt-1 text-sm font-medium text-[var(--fg)]">
                    {Array.isArray(v) ? v.join(", ") : String(v ?? "—")}
                  </dd>
                </div>
              ))}
            </dl>
          )}
        </CardContent>
      </Card>

      {/* Status History */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <CheckCircle2 className="size-4 text-[var(--accent)]" aria-hidden="true" />
            Status history
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {detail.statusHistory.length === 0 ? (
            <p className="text-sm text-[var(--fg-muted)]">No status transitions recorded.</p>
          ) : (
            detail.statusHistory.map((h, i) => (
              <div
                key={`${h.status}-${i}`}
                className="flex items-center justify-between gap-2 rounded-[var(--radius-md)] border border-[var(--border)] px-3 py-2 text-sm"
              >
                <div className="flex items-center gap-2">
                  <Badge variant="neutral">{h.status}</Badge>
                  {h.roundName ? (
                    <span className="text-xs text-[var(--fg-muted)]">{h.roundName}</span>
                  ) : null}
                </div>
                <span className="text-xs text-[var(--fg-muted)]">
                  {h.changedAt || h.at ? formatDate((h.changedAt || h.at)!, true) : "—"}
                </span>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      <ConfirmDialog
        open={withdrawOpen}
        onOpenChange={setWithdrawOpen}
        title="Withdraw application?"
        description={`Withdraw your application for ${detail.companyName} — ${detail.jobTitle}. This action cannot be undone.`}
        confirmLabel="Confirm withdrawal"
        variant="danger"
        loading={patchMutation.isPending}
        onConfirm={handleConfirmWithdraw}
      />

      <ConfirmDialog
        open={declineOpen}
        onOpenChange={setDeclineOpen}
        title="Decline selected offer?"
        description={`Decline your selected offer from ${detail.companyName} — ${detail.jobTitle}. This records OFFER_DECLINED permanently.`}
        confirmLabel="Confirm decline"
        variant="danger"
        loading={patchMutation.isPending}
        onConfirm={handleConfirmDeclineOffer}
      />
    </div>
  );
}
