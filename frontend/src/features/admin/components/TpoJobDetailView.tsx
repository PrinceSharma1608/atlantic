"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, Download, FileSpreadsheet, Info, Upload } from "lucide-react";
import { ErrorState } from "@/components/feedback/ErrorState";
import { CardListSkeleton } from "@/components/feedback/Skeletons";
import { toast } from "@/components/feedback/toaster";
import { PageHeader } from "@/components/layout/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  useBulkApplicantActionMutation,
  useManageTpoJobMutation,
  useTpoApplicantsQuery,
  useTpoJobsQuery,
} from "@/features/admin/hooks/use-tpo-jobs";
import { isApiError } from "@/lib/api/errors";
import {
  buildApplicantsCsv,
  buildApplicantsXlsxBytes,
  buildBulkApplicantActionPayload,
  parseRegNoSpreadsheet,
  type ParsedRegNoUpload,
} from "@/lib/utils/csv";
import type { JobPostingStatus } from "@/types/domain";

function formatApplicantCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "boolean") return value ? "false" === String(value) ? "false" : "true" : "false";
  if (Array.isArray(value)) return value.join(", ");
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

/** TPO Job Manage + Applicants Grid + Atomic Bulk Shortlist/Reject/Select view. */
export function TpoJobDetailView({ jobId }: { jobId: number }) {
  const jobsQuery = useTpoJobsQuery();
  const jobSummary = jobsQuery.data?.jobs.find((j) => j.jobId === jobId);

  const [regNoFilter, setRegNoFilter] = useState("");
  const [roundIdFilter, setRoundIdFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");

  const parsedRoundFilter = roundIdFilter.trim() ? Number.parseInt(roundIdFilter.trim(), 10) : null;
  const applicantsQuery = useTpoApplicantsQuery(jobId, {
    regNo: regNoFilter.trim() || undefined,
    roundId: parsedRoundFilter,
    status: statusFilter || undefined,
  });

  const manageMutation = useManageTpoJobMutation(jobId);
  const bulkMutation = useBulkApplicantActionMutation(jobId);

  const [selectedRegNos, setSelectedRegNos] = useState<string[]>([]);
  const [uploadPreview, setUploadPreview] = useState<ParsedRegNoUpload | null>(null);
  const [targetStatus, setTargetStatus] = useState<"SHORTLISTED" | "REJECTED" | "SELECTED">(
    "SHORTLISTED",
  );
  const [targetRoundId, setTargetRoundId] = useState("");
  const [rejectRemaining, setRejectRemaining] = useState(false);
  const [confirmRejectOpen, setConfirmRejectOpen] = useState(false);
  const [invalidRegNosError, setInvalidRegNosError] = useState<string[] | null>(null);

  const activeRegNos = Array.from(
    new Set([...selectedRegNos, ...(uploadPreview?.validRegNos ?? [])]),
  );

  const handleLifecycleTransition = async (nextStatus: JobPostingStatus) => {
    try {
      await manageMutation.mutateAsync({ status: nextStatus });
      toast.success(`Job status updated to ${nextStatus}`);
    } catch (error) {
      toast.error(isApiError(error) ? error.message : "Transition failed");
    }
  };

  const handleExportCsv = () => {
    if (!applicantsQuery.data) return;
    const csv = buildApplicantsCsv(applicantsQuery.data.columns, applicantsQuery.data.rows);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `job-${jobId}-applicants.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportXlsx = () => {
    if (!applicantsQuery.data) return;
    const bytes = buildApplicantsXlsxBytes(applicantsQuery.data.columns, applicantsQuery.data.rows);
    const blob = new Blob([new Uint8Array(bytes)], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `job-${jobId}-applicants.xlsx`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleFileUpload = async (file: File | null) => {
    if (!file) return;
    const parsed = await parseRegNoSpreadsheet(file);
    setUploadPreview(parsed);
    toast.info(
      `Parsed ${parsed.validRegNos.length} valid registration number(s)`,
      parsed.invalidEntries.length > 0
        ? `${parsed.invalidEntries.length} invalid cell(s) skipped.`
        : undefined,
    );
  };

  const executeBulkAction = async () => {
    setInvalidRegNosError(null);
    const payload = buildBulkApplicantActionPayload({
      regNos: activeRegNos,
      status: targetStatus,
      roundId: targetRoundId.trim() ? Number.parseInt(targetRoundId.trim(), 10) : null,
      rejectRemaining,
    });

    try {
      const res = await bulkMutation.mutateAsync(payload);
      toast.success(
        `${res.updatedCount} updated to ${res.status}`,
        res.rejectedRemainingCount > 0
          ? `${res.rejectedRemainingCount} remaining candidate(s) rejected.`
          : undefined,
      );
      setSelectedRegNos([]);
      setUploadPreview(null);
      setRejectRemaining(false);
      setConfirmRejectOpen(false);
    } catch (error) {
      setConfirmRejectOpen(false);
      if (isApiError(error)) {
        if (error.invalidRegNos && error.invalidRegNos.length > 0) {
          setInvalidRegNosError(error.invalidRegNos);
        }
        toast.error(error.message);
      } else {
        toast.error("Bulk update failed");
      }
    }
  };

  const handleBulkSubmit = () => {
    if (activeRegNos.length === 0) {
      toast.error("Select applicants or upload a sheet of 10-digit registration numbers.");
      return;
    }
    if (rejectRemaining) {
      setConfirmRejectOpen(true);
      return;
    }
    void executeBulkAction();
  };

  return (
    <div className="space-y-6 pb-10">
      <Link
        href="/admin/jobs"
        className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-primary hover:underline"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        <span>Back to jobs</span>
      </Link>

      <PageHeader
        title={
          applicantsQuery.data
            ? `${applicantsQuery.data.companyName} · ${applicantsQuery.data.jobTitle}`
            : jobSummary
              ? `${jobSummary.companyName} · ${jobSummary.jobTitle}`
              : `Job #${jobId}`
        }
        description="Manage posting lifecycle, filter applicants, and publish round results"
        actions={
          jobSummary ? (
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="neutral">{jobSummary.status}</Badge>
              {jobSummary.status === "PUBLISHED" ? (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => void handleLifecycleTransition("CLOSED")}
                  loading={manageMutation.isPending}
                >
                  Close applications
                </Button>
              ) : null}
              {jobSummary.status === "CLOSED" ? (
                <Button
                  size="sm"
                  onClick={() => void handleLifecycleTransition("COMPLETED")}
                  loading={manageMutation.isPending}
                >
                  Mark completed
                </Button>
              ) : null}
            </div>
          ) : null
        }
      />

      <div className="flex items-start gap-2.5 rounded-md border border-border bg-surface-muted/40 p-3 text-xs text-muted-foreground">
        <Info className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
        <span>
          Original application form fields lock once a job is published. Full job-edit prefill
          (`ManageJob GET`) is pending on the backend.
        </span>
      </div>

      {/* Filters & Export */}
      <Card>
        <CardHeader className="flex-row flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle>Applicants ({applicantsQuery.data?.totalApplications ?? 0})</CardTitle>
            <CardDescription>
              Filter by registration number, round ID, or application status.
            </CardDescription>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={!applicantsQuery.data || applicantsQuery.data.rows.length === 0}
              onClick={handleExportCsv}
            >
              <Download className="size-3.5" aria-hidden="true" />
              <span>Export CSV</span>
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={!applicantsQuery.data || applicantsQuery.data.rows.length === 0}
              onClick={handleExportXlsx}
            >
              <FileSpreadsheet className="size-3.5" aria-hidden="true" />
              <span>Export XLSX</span>
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1">
              <Label htmlFor="filter-regno">Registration number</Label>
              <Input
                id="filter-regno"
                placeholder="2400000001"
                value={regNoFilter}
                onChange={(e) => setRegNoFilter(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="filter-round">Round ID</Label>
              <Input
                id="filter-round"
                inputMode="numeric"
                placeholder="e.g. 10"
                value={roundIdFilter}
                onChange={(e) => setRoundIdFilter(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="filter-status">Status</Label>
              <select
                id="filter-status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="h-11 w-full rounded-md border border-border bg-surface px-3 text-sm"
              >
                <option value="">All statuses</option>
                <option value="APPLIED">APPLIED</option>
                <option value="SHORTLISTED">SHORTLISTED</option>
                <option value="REJECTED">REJECTED</option>
                <option value="SELECTED">SELECTED</option>
                <option value="WITHDRAWN">WITHDRAWN</option>
                <option value="PLACED">PLACED</option>
              </select>
            </div>
          </div>

          {applicantsQuery.isPending ? (
            <CardListSkeleton rows={3} />
          ) : applicantsQuery.isError ? (
            <ErrorState
              message={
                isApiError(applicantsQuery.error)
                  ? applicantsQuery.error.message
                  : "Could not load applicants."
              }
              requestId={
                isApiError(applicantsQuery.error) ? applicantsQuery.error.requestId : undefined
              }
              onRetry={() => void applicantsQuery.refetch()}
            />
          ) : applicantsQuery.data.rows.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              No matching applicants found.
            </p>
          ) : (
            <div className="overflow-x-auto rounded-md border border-border">
              <table className="w-full text-left text-sm">
                <thead className="bg-surface-muted/60 text-xs uppercase text-muted-foreground">
                  <tr>
                    <th className="w-10 px-3 py-2.5">
                      <span className="sr-only">Select</span>
                    </th>
                    {applicantsQuery.data.columns.map((col) => (
                      <th key={col.key} className="whitespace-nowrap px-3 py-2.5 font-semibold">
                        {col.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {applicantsQuery.data.rows.map((row, rIdx) => {
                    const regNo = String(row.reg_no ?? "");
                    const checked = selectedRegNos.includes(regNo);
                    return (
                      <tr key={`${regNo}-${rIdx}`} className="hover:bg-surface-muted/30">
                        <td className="px-3 py-2.5">
                          <input
                            type="checkbox"
                            aria-label={`Select ${regNo}`}
                            checked={checked}
                            onChange={(e) => {
                              setSelectedRegNos((prev) =>
                                e.target.checked
                                  ? [...prev, regNo]
                                  : prev.filter((item) => item !== regNo),
                              );
                            }}
                            className="size-4 accent-primary"
                          />
                        </td>
                        {applicantsQuery.data.columns.map((col) => (
                          <td
                            key={col.key}
                            className="whitespace-nowrap px-3 py-2.5 tabular-nums"
                          >
                            {formatApplicantCell(row[col.key])}
                          </td>
                        ))}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Bulk recruitment action */}
      <Card>
        <CardHeader>
          <CardTitle>Publish round shortlist or selection</CardTitle>
          <CardDescription>
            Atomic JSON update for selected applicants or an uploaded Excel/CSV sheet.{" "}
            <strong>SELECTED</strong> means company chosen (not confirmed <strong>PLACED</strong>).
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {invalidRegNosError ? (
            <div
              role="alert"
              className="space-y-1 rounded-md border border-danger/35 bg-danger-soft p-3 text-xs text-danger-soft-foreground"
            >
              <p className="font-semibold">
                Batch rejected (no changes applied). Invalid registration numbers for this stage:
              </p>
              <p className="font-mono">{invalidRegNosError.join(", ")}</p>
            </div>
          ) : null}

          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-md border border-border bg-surface px-3 py-2 text-sm font-medium hover:border-primary">
              <Upload className="size-4 text-primary" aria-hidden="true" />
              <span>Import Excel/CSV reg_nos</span>
              <input
                type="file"
                accept=".csv,.xlsx,.xls"
                className="sr-only"
                onChange={(e) => void handleFileUpload(e.target.files?.[0] ?? null)}
              />
            </label>
            <span className="text-xs text-muted-foreground">
              {activeRegNos.length} registration number(s) queued
            </span>
          </div>

          {uploadPreview ? (
            <div className="rounded-md border border-border bg-surface-muted/40 p-3 text-xs space-y-1">
              <p>
                Preview: <strong>{uploadPreview.validRegNos.length}</strong> valid ·{" "}
                <strong>{uploadPreview.invalidEntries.length}</strong> invalid ·{" "}
                <strong>{uploadPreview.duplicateCount}</strong> duplicates ·{" "}
                <strong>{uploadPreview.blankCount}</strong> blanks
              </p>
              {uploadPreview.invalidEntries.length > 0 ? (
                <p className="text-danger">
                  Skipped invalid values: {uploadPreview.invalidEntries.join(", ")}
                </p>
              ) : null}
            </div>
          ) : null}

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1">
              <Label htmlFor="bulk-status">Target status</Label>
              <select
                id="bulk-status"
                value={targetStatus}
                onChange={(e) =>
                  setTargetStatus(e.target.value as "SHORTLISTED" | "REJECTED" | "SELECTED")
                }
                className="h-11 w-full rounded-md border border-border bg-surface px-3 text-sm"
              >
                <option value="SHORTLISTED">SHORTLISTED</option>
                <option value="REJECTED">REJECTED</option>
                <option value="SELECTED">SELECTED (Not PLACED)</option>
              </select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="bulk-round">Round ID (for SHORTLISTED/REJECTED)</Label>
              <Input
                id="bulk-round"
                inputMode="numeric"
                placeholder="e.g. 10"
                value={targetRoundId}
                onChange={(e) => setTargetRoundId(e.target.value)}
              />
            </div>
            <div className="flex items-end pb-2">
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={rejectRemaining}
                  onChange={(e) => setRejectRemaining(e.target.checked)}
                  className="size-4 accent-primary"
                />
                <span>Reject remaining in source stage</span>
              </label>
            </div>
          </div>

          <div className="flex justify-end">
            <Button
              type="button"
              onClick={handleBulkSubmit}
              loading={bulkMutation.isPending}
              disabled={activeRegNos.length === 0}
            >
              Publish results
            </Button>
          </div>
        </CardContent>
      </Card>

      <ConfirmDialog
        open={confirmRejectOpen}
        onOpenChange={setConfirmRejectOpen}
        title="Reject remaining candidates in source stage?"
        description={`You are updating ${activeRegNos.length} student(s) to ${targetStatus} and rejecting all other candidates currently in that source stage.`}
        confirmLabel="Confirm & publish"
        variant="danger"
        loading={bulkMutation.isPending}
        onConfirm={() => void executeBulkAction()}
      />
    </div>
  );
}
