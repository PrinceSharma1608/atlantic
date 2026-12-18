"use client";

import { useState } from "react";
import { FileEdit, Plus } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { EmptyState } from "@/components/feedback/EmptyState";
import { ErrorState } from "@/components/feedback/ErrorState";
import { CardListSkeleton } from "@/components/feedback/Skeletons";
import { toast } from "@/components/feedback/toaster";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  buildCorrectionPayload,
  useCreateCorrectionRequestMutation,
  useStudentCorrectionRequestsQuery,
} from "@/features/corrections/hooks/use-corrections";
import { isApiError } from "@/lib/api/errors";
import { formatDate } from "@/lib/utils/date";

const CORRECTION_FIELD_OPTIONS = [
  { key: "sgpa", label: "Semester SGPA" },
  { key: "active_backlogs", label: "Active Backlogs" },
  { key: "total_backlogs", label: "Total Backlogs" },
  { key: "name", label: "Full Name" },
  { key: "phone_no", label: "Phone Number" },
  { key: "personal_email", label: "Personal Email" },
] as const;

export function StudentCorrectionsView() {
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [fieldKey, setFieldKey] = useState<string>("sgpa");
  const [semester, setSemester] = useState<string>("4");
  const [proposedValue, setProposedValue] = useState("");
  const [reason, setReason] = useState("");

  const listQuery = useStudentCorrectionRequestsQuery(statusFilter || undefined);
  const createMutation = useCreateCorrectionRequestMutation();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reason.trim() || !proposedValue.trim()) {
      toast.error("Please enter both a proposed value and a reason.");
      return;
    }
    try {
      const payload = buildCorrectionPayload({
        reason,
        fieldKey,
        proposedValue,
        semester: fieldKey === "sgpa" ? Number(semester) : null,
      });
      await createMutation.mutateAsync(payload);
      toast.success("Correction request submitted", "The Placement Cell will review your request.");
      setReason("");
      setProposedValue("");
    } catch (error) {
      toast.error("Could not submit correction request", {
        description: isApiError(error) ? error.message : undefined,
        requestId: isApiError(error) ? error.requestId : undefined,
      });
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Correction Requests"
        description="Request updates to locked personal or academic biodata fields."
      />

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Plus className="size-4 text-[var(--accent)]" aria-hidden="true" />
            New correction request
          </CardTitle>
          <CardDescription>
            Specify the field, proposed value, and supporting reason for the TPO team.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="cr-field">Field</Label>
                <select
                  id="cr-field"
                  value={fieldKey}
                  onChange={(e) => setFieldKey(e.target.value)}
                  className="h-11 w-full rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] px-3 text-sm text-[var(--fg)]"
                >
                  {CORRECTION_FIELD_OPTIONS.map((opt) => (
                    <option key={opt.key} value={opt.key}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              {fieldKey === "sgpa" ? (
                <div className="space-y-1.5">
                  <Label htmlFor="cr-sem">Semester</Label>
                  <select
                    id="cr-sem"
                    value={semester}
                    onChange={(e) => setSemester(e.target.value)}
                    className="h-11 w-full rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] px-3 text-sm text-[var(--fg)]"
                  >
                    {[1, 2, 3, 4, 5, 6, 7, 8].map((s) => (
                      <option key={s} value={String(s)}>
                        Semester {s}
                      </option>
                    ))}
                  </select>
                </div>
              ) : null}

              <div className="space-y-1.5">
                <Label htmlFor="cr-value">Proposed value</Label>
                <Input
                  id="cr-value"
                  value={proposedValue}
                  onChange={(e) => setProposedValue(e.target.value)}
                  placeholder={fieldKey === "sgpa" ? "e.g. 8.95" : "Enter corrected value"}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="cr-reason">Reason</Label>
              <Textarea
                id="cr-reason"
                rows={3}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Explain why this record needs correction (e.g., re-evaluation grade sheet updated)."
              />
            </div>

            <div className="flex justify-end">
              <Button type="submit" loading={createMutation.isPending}>
                Submit correction request
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <FileEdit className="size-4 text-[var(--accent)]" aria-hidden="true" />
              Request history
            </CardTitle>
            <CardDescription>Track review status and remarks from the Placement Cell.</CardDescription>
          </div>
          <select
            aria-label="Filter correction requests by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-10 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] px-3 text-sm text-[var(--fg)]"
          >
            <option value="">All statuses</option>
            <option value="PENDING">Pending</option>
            <option value="RESOLVED">Resolved</option>
            <option value="REJECTED">Rejected</option>
          </select>
        </CardHeader>
        <CardContent>
          {listQuery.isPending ? (
            <CardListSkeleton rows={2} />
          ) : listQuery.isError ? (
            <ErrorState
              message="Could not load correction requests."
              requestId={isApiError(listQuery.error) ? listQuery.error.requestId : undefined}
              onRetry={() => void listQuery.refetch()}
            />
          ) : (listQuery.data?.requests.length ?? 0) === 0 ? (
            <EmptyState
              icon={FileEdit}
              title="No correction requests yet"
              description="Submit a request above if any locked personal or academic field needs an update."
            />
          ) : (
            <div className="space-y-3">
              {listQuery.data!.requests.map((req) => (
                <div
                  key={req.requestId}
                  className="rounded-[var(--radius-md)] border border-[var(--border)] p-4 space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-semibold">Request #{req.requestId}</span>
                    <Badge
                      variant={
                        req.status === "RESOLVED"
                          ? "success"
                          : req.status === "REJECTED"
                            ? "danger"
                            : "warning"
                      }
                    >
                      {req.status}
                    </Badge>
                  </div>
                  <p className="text-sm text-[var(--fg)]">{req.reason}</p>
                  <pre className="overflow-x-auto rounded bg-[var(--surface-muted)] p-2 text-xs text-[var(--fg-muted)]">
                    {JSON.stringify(req.requestedChanges, null, 2)}
                  </pre>
                  {req.remark ? (
                    <p className="text-xs text-[var(--fg-muted)]">
                      <span className="font-semibold text-[var(--fg)]">TPO Remark:</span> {req.remark}
                    </p>
                  ) : null}
                  <p className="text-xs text-[var(--fg-muted)]">
                    Submitted {formatDate(req.createdAt, true)}
                    {req.resolvedAt ? ` · Updated ${formatDate(req.resolvedAt, true)}` : ""}
                  </p>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
