"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, Award, BellRing, Download, FileSpreadsheet, Info, Lock, Upload } from "lucide-react";
import { ErrorState } from "@/components/feedback/ErrorState";
import { CardListSkeleton } from "@/components/feedback/Skeletons";
import { TpoAccessDenied } from "@/components/feedback/TpoAccessDenied";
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
import {
  canCompleteJob,
  useTpoConfirmPlacementsMutation,
  useTpoJobExcelImportMutation,
  useTpoJobPlacementsQuery,
  useTpoManageJobDetailQuery,
  useTpoOfferDeclinedMutation,
  useTpoRequestJobUpdateMutation,
} from "@/features/tpo/hooks/use-tpo-admin";
import { API_ROUTES } from "@/lib/api/routes";
import { isApiError } from "@/lib/api/errors";
import {
  buildApplicantsCsv,
  buildApplicantsXlsxBytes,
  buildBulkApplicantActionPayload,
  parseRegNoSpreadsheet,
  type ParsedRegNoUpload,
} from "@/lib/utils/csv";
import { formatDate } from "@/lib/utils/date";
import { formatInrToLpa as formatCtcAsLpa } from "@/lib/utils/format";
import type { ApplicationFieldConfig, JobPostingStatus } from "@/types/domain";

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

  const manageJobQuery = useTpoManageJobDetailQuery(jobId);
  const placementsQuery = useTpoJobPlacementsQuery(jobId);
  const manageMutation = useManageTpoJobMutation(jobId);
  const bulkMutation = useBulkApplicantActionMutation(jobId);
  const requestUpdateMutation = useTpoRequestJobUpdateMutation(jobId);
  const confirmPlacementsMutation = useTpoConfirmPlacementsMutation(jobId);
  const offerDeclinedMutation = useTpoOfferDeclinedMutation(jobId);
  const applicantsImportMutation = useTpoJobExcelImportMutation(jobId, "applicants");
  const placementsImportMutation = useTpoJobExcelImportMutation(jobId, "placements");

  const [importKind, setImportKind] = useState<"applicants" | "placements">("applicants");
  const [excelImportFile, setExcelImportFile] = useState<File | null>(null);
  const [excelPreviewToken, setExcelPreviewToken] = useState<string | null>(null);
  const [excelPreviewSummary, setExcelPreviewSummary] = useState<string | null>(null);

  const [editAllowedOverride, setEditAllowedOverride] = useState<boolean | null>(null);
  const [editClosesAtOverride, setEditClosesAtOverride] = useState<string | null>(null);
  const [updateFieldLabel, setUpdateFieldLabel] = useState("");
  const [updateFieldType, setUpdateFieldType] = useState<"text" | "textarea" | "url" | "number">("text");
  const [placementCtc, setPlacementCtc] = useState("");
  const [placementStipend, setPlacementStipend] = useState("");

  const editAllowedDraft = editAllowedOverride ?? Boolean(manageJobQuery.data?.editAllowed);
  const editClosesAtDraft =
    editClosesAtOverride ??
    (manageJobQuery.data?.editClosesAt ? manageJobQuery.data.editClosesAt.slice(0, 16) : "");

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
        (res.rejectedRemainingCount ?? 0) > 0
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

  const activeStatus = manageJobQuery.data?.status ?? jobSummary?.status;
  const completeAllowed = canCompleteJob(applicantsQuery.data?.rows);

  if (
    (applicantsQuery.isError && isApiError(applicantsQuery.error) && applicantsQuery.error.status === 403) ||
    (manageJobQuery.isError && isApiError(manageJobQuery.error) && manageJobQuery.error.status === 403)
  ) {
    return (
      <div className="space-y-6 pb-10">
        <Link
          href="/admin/jobs"
          className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-primary hover:underline"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          <span>Back to jobs</span>
        </Link>
        <TpoAccessDenied />
      </div>
    );
  }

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
            : manageJobQuery.data
              ? `${manageJobQuery.data.companyName} · ${manageJobQuery.data.jobTitle}`
              : jobSummary
                ? `${jobSummary.companyName} · ${jobSummary.jobTitle}`
                : `Job #${jobId}`
        }
        description="Manage posting lifecycle, edit window, info updates, and placements"
        actions={
          activeStatus ? (
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="neutral">{activeStatus}</Badge>
              {activeStatus === "DRAFT" ? (
                <Button
                  size="sm"
                  onClick={() => void handleLifecycleTransition("PUBLISHED")}
                  loading={manageMutation.isPending}
                >
                  Publish
                </Button>
              ) : null}
              {activeStatus === "PUBLISHED" ? (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => void handleLifecycleTransition("CLOSED")}
                  loading={manageMutation.isPending}
                >
                  Close applications
                </Button>
              ) : null}
              {activeStatus === "CLOSED" ? (
                <>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => void handleLifecycleTransition("PUBLISHED")}
                    loading={manageMutation.isPending}
                  >
                    Reopen
                  </Button>
                  <Button
                    size="sm"
                    disabled={!completeAllowed}
                    title={
                      completeAllowed
                        ? "Mark job completed"
                        : "All SELECTED applicants must be marked PLACED or OFFER_DECLINED before completing this job"
                    }
                    onClick={() => void handleLifecycleTransition("COMPLETED")}
                    loading={manageMutation.isPending}
                  >
                    Mark completed
                  </Button>
                </>
              ) : null}
            </div>
          ) : null
        }
      />

      <div className="flex items-start gap-2.5 rounded-md border border-border bg-surface-muted/40 p-3 text-xs text-muted-foreground">
        <Info className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
        <span>
          Original application form fields lock once a job is published.
          {!completeAllowed
            ? " Selected applicants remain — confirm placements or mark offer declined before completing this drive."
            : ""}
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

      {/* Edit Window Controls */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Lock className="size-4 text-primary" aria-hidden="true" />
            Application edit window
          </CardTitle>
          <CardDescription>
            Allow applicants to edit their submitted answers while the edit window is open.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="flex items-center gap-2.5 text-sm">
              <input
                type="checkbox"
                checked={editAllowedDraft}
                onChange={(e) => setEditAllowedOverride(e.target.checked)}
                className="h-4 w-4 rounded border-border"
              />
              <span>Allow student application edits</span>
            </label>
            <div className="space-y-1.5">
              <Label htmlFor="tpo-edit-closes">Edit closes at (optional)</Label>
              <Input
                id="tpo-edit-closes"
                type="datetime-local"
                value={editClosesAtDraft}
                disabled={!editAllowedDraft}
                onChange={(e) => setEditClosesAtOverride(e.target.value)}
              />
            </div>
          </div>
          <div className="flex justify-end">
            <Button
              type="button"
              variant="secondary"
              loading={manageMutation.isPending}
              onClick={async () => {
                try {
                  await manageMutation.mutateAsync({
                    editAllowed: editAllowedDraft,
                    editClosesAt: editClosesAtDraft ? new Date(editClosesAtDraft).toISOString() : null,
                  });
                  toast.success("Edit window updated");
                } catch (error) {
                  toast.error(isApiError(error) ? error.message : "Could not update edit window");
                }
              }}
            >
              Save edit window
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Request Additional Info Update */}
      {activeStatus === "PUBLISHED" || activeStatus === "CLOSED" ? (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <BellRing className="size-4 text-primary" aria-hidden="true" />
              Request additional info update
            </CardTitle>
            <CardDescription>
              Prompt all active applicants to submit an extra field after applying.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="tpo-upd-label">Field label</Label>
                <Input
                  id="tpo-upd-label"
                  placeholder="e.g. GitHub Repository URL"
                  value={updateFieldLabel}
                  onChange={(e) => setUpdateFieldLabel(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="tpo-upd-type">Field type</Label>
                <select
                  id="tpo-upd-type"
                  value={updateFieldType}
                  onChange={(e) =>
                    setUpdateFieldType(e.target.value as "text" | "textarea" | "url" | "number")
                  }
                  className="h-11 w-full rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] px-3 text-sm text-[var(--fg)]"
                >
                  <option value="text">Short text</option>
                  <option value="textarea">Long text</option>
                  <option value="url">URL</option>
                  <option value="number">Number</option>
                </select>
              </div>
            </div>
            <div className="flex justify-end">
              <Button
                type="button"
                variant="secondary"
                loading={requestUpdateMutation.isPending}
                onClick={async () => {
                  if (!updateFieldLabel.trim()) {
                    toast.error("Enter a field label");
                    return;
                  }
                  const newField: ApplicationFieldConfig = {
                    id: `upd_${updateFieldLabel.trim().toLowerCase().replace(/[^a-z0-9]+/g, "_")}`,
                    label: updateFieldLabel.trim(),
                    source: "custom",
                    type: updateFieldType,
                    required: true,
                  };
                  try {
                    await requestUpdateMutation.mutateAsync([newField]);
                    toast.success("Info update requested for applicants");
                    setUpdateFieldLabel("");
                  } catch (error) {
                    toast.error(isApiError(error) ? error.message : "Could not send info update");
                  }
                }}
              >
                Send update request
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {/* Confirm Placements & Decline Offers */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Award className="size-4 text-primary" aria-hidden="true" />
            Placements &amp; offer outcomes
          </CardTitle>
          <CardDescription>
            Confirm SELECTED candidates as PLACED or mark them OFFER_DECLINED. Confirmed placements:{" "}
            {placementsQuery.data?.totalPlacements ?? 0}.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="tpo-place-ctc">Override CTC in INR/yr (optional)</Label>
              <Input
                id="tpo-place-ctc"
                inputMode="numeric"
                placeholder="e.g. 1400000"
                value={placementCtc}
                onChange={(e) => setPlacementCtc(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="tpo-place-stipend">Stipend in INR/mo (optional)</Label>
              <Input
                id="tpo-place-stipend"
                inputMode="numeric"
                placeholder="e.g. 40000"
                value={placementStipend}
                onChange={(e) => setPlacementStipend(e.target.value)}
              />
            </div>
          </div>

          <div className="flex flex-wrap justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={activeRegNos.length === 0}
              loading={offerDeclinedMutation.isPending}
              onClick={async () => {
                try {
                  const res = await offerDeclinedMutation.mutateAsync(activeRegNos);
                  toast.success(`${res.updatedCount} marked OFFER_DECLINED`);
                  setSelectedRegNos([]);
                } catch (error) {
                  toast.error(isApiError(error) ? error.message : "Could not mark offer declined");
                }
              }}
            >
              Mark OFFER_DECLINED ({activeRegNos.length})
            </Button>
            <Button
              type="button"
              disabled={activeRegNos.length === 0}
              loading={confirmPlacementsMutation.isPending}
              onClick={async () => {
                try {
                  const res = await confirmPlacementsMutation.mutateAsync(
                    activeRegNos.map((regNo) => ({
                      regNo,
                      ctc: placementCtc.trim() ? Number(placementCtc.trim()) : undefined,
                      stipend: placementStipend.trim() ? Number(placementStipend.trim()) : undefined,
                    })),
                  );
                  toast.success(`${res.confirmedCount} student(s) confirmed as PLACED`);
                  setSelectedRegNos([]);
                } catch (error) {
                  toast.error(isApiError(error) ? error.message : "Could not confirm placements");
                }
              }}
            >
              Confirm PLACED ({activeRegNos.length})
            </Button>
          </div>

          {(placementsQuery.data?.rows.length ?? 0) > 0 ? (
            <div className="space-y-2 border-t border-border pt-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Confirmed placement records
              </p>
              {placementsQuery.data!.rows.map((p) => (
                <div
                  key={p.placementId}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border px-3 py-2 text-sm"
                >
                  <span className="font-medium">
                    {p.regNo} {p.name ? `· ${p.name}` : ""}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {p.ctc !== null ? formatCtcAsLpa(p.ctc) : "—"} · {formatDate(p.placedAt, true)}
                  </span>
                </div>
              ))}
            </div>
          ) : null}
        </CardContent>
      </Card>

      {/* Excel Import (Applicants & Placements Preview/Confirm) */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <FileSpreadsheet className="size-4 text-primary" aria-hidden="true" />
            Server Excel Import (Applicants &amp; Placements)
          </CardTitle>
          <CardDescription>
            Download a blank .xlsx template, preview changes, then confirm within 10 minutes.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <select
              aria-label="Excel import type"
              value={importKind}
              onChange={(e) => {
                setImportKind(e.target.value as "applicants" | "placements");
                setExcelPreviewToken(null);
                setExcelPreviewSummary(null);
              }}
              className="h-10 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] px-3 text-sm"
            >
              <option value="applicants">Applicants shortlist / select / reject</option>
              <option value="placements">Confirmed placements (SELECTED → PLACED)</option>
            </select>
            <Button type="button" variant="outline" size="sm" asChild>
              <a
                href={`/api/proxy${
                  importKind === "applicants"
                    ? API_ROUTES.tpo.applicantsImport(jobId)
                    : API_ROUTES.tpo.placementsImport(jobId)
                }`}
                download
              >
                <Download className="size-3.5" aria-hidden="true" />
                Download template
              </a>
            </Button>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <input
              type="file"
              accept=".xlsx"
              onChange={(e) => {
                setExcelImportFile(e.target.files?.[0] ?? null);
                setExcelPreviewToken(null);
                setExcelPreviewSummary(null);
              }}
              className="text-sm"
            />
            <Button
              type="button"
              variant="secondary"
              disabled={!excelImportFile}
              loading={
                applicantsImportMutation.isPending || placementsImportMutation.isPending
              }
              onClick={async () => {
                if (!excelImportFile) return;
                try {
                  const mut =
                    importKind === "applicants"
                      ? applicantsImportMutation
                      : placementsImportMutation;
                  const res = await mut.mutateAsync({
                    file: excelImportFile,
                    mode: "preview",
                  });
                  setExcelPreviewToken(res.previewToken ?? null);
                  setExcelPreviewSummary(
                    `Preview ready: ${res.rows?.length ?? 0} row(s), ${
                      res.rejectedRemaining?.length ?? 0
                    } rejected remaining.`,
                  );
                } catch (err) {
                  toast.error(isApiError(err) ? err.message : "Excel preview failed");
                }
              }}
            >
              Preview workbook
            </Button>
            {excelPreviewToken ? (
              <Button
                type="button"
                loading={
                  applicantsImportMutation.isPending || placementsImportMutation.isPending
                }
                onClick={async () => {
                  if (!excelImportFile || !excelPreviewToken) return;
                  try {
                    const mut =
                      importKind === "applicants"
                        ? applicantsImportMutation
                        : placementsImportMutation;
                    const res = await mut.mutateAsync({
                      file: excelImportFile,
                      mode: "confirm",
                      previewToken: excelPreviewToken,
                    });
                    toast.success(
                      `Confirmed (${res.updatedCount ?? res.confirmedCount ?? 0} updated)`,
                    );
                    setExcelPreviewToken(null);
                    setExcelPreviewSummary(null);
                    setExcelImportFile(null);
                  } catch (err) {
                    toast.error(isApiError(err) ? err.message : "Excel confirm failed");
                  }
                }}
              >
                Confirm import
              </Button>
            ) : null}
          </div>

          {excelPreviewSummary ? (
            <p className="rounded-md bg-surface-muted p-3 text-xs text-foreground">
              {excelPreviewSummary}
            </p>
          ) : null}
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
