"use client";
import { TpoCreateJobView } from "./TpoCreateJobView";
import { useTpoJobOptionsQuery, useTpoFormOptionsQuery } from "@/features/tpo/hooks/use-tpo-admin";
import { Pick, localDate } from "@/features/tpo/components/Controls";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Award,
  BellRing,
  Download,
  FileSpreadsheet,
  Info,
  Lock,
  Upload,
} from "lucide-react";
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
  if (typeof value === "boolean")
    return value ? ("false" === String(value) ? "false" : "true") : "false";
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
  const [edit, setEdit] = useState<"edit" | "publish" | null>(null);
  const jobOptions = useTpoJobOptionsQuery(jobId);
  const forms = useTpoFormOptionsQuery(jobId).data;
  const [questions, setQuestions] = useState<ApplicationFieldConfig[]>([]);
  const [preview, showPreview] = useState<import("@/types/domain").ExcelImportPreviewResponse>();
  const [rejectOthers, reject] = useState(false);
  const [offers, updateOffers] = useState<Record<string, Record<string, string>>>({});
  const [placementCtc, setPlacementCtc] = useState("");
  const [placementStipend, setPlacementStipend] = useState("");

  const editAllowedDraft = editAllowedOverride ?? Boolean(manageJobQuery.data?.editAllowed);
  const editClosesAtDraft = editClosesAtOverride ?? localDate(manageJobQuery.data?.editClosesAt);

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
    if (jobOptions.data && (!action || activeRegNos.some((id) => !action.regNos.includes(id))))
      return toast.error("Review the selected students. Some are ineligible for this action.");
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
  const candidates = jobOptions.data?.candidates;
  const completeAllowed = candidates?.length === 0 && canCompleteJob(applicantsQuery.data?.rows);
  const actions =
    jobOptions.data?.actions.filter((x) =>
      ["REJECTED", "SHORTLISTED", "SELECTED"].includes(x.status),
    ) ?? [];
  const action = actions.find(
    (x) => x.status === targetStatus && String(x.roundId ?? "") === targetRoundId,
  );
  if (edit && manageJobQuery.data)
    return (
      <TpoCreateJobView
        job={manageJobQuery.data}
        publish={edit === "publish"}
        close={() => setEdit(null)}
      />
    );

  if (
    (applicantsQuery.isError &&
      isApiError(applicantsQuery.error) &&
      applicantsQuery.error.status === 403) ||
    (manageJobQuery.isError &&
      isApiError(manageJobQuery.error) &&
      manageJobQuery.error.status === 403)
  ) {
    return (
      <div className="space-y-6 pb-10">
        <Link
          href="/admin/jobs"
          className="text-primary inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold hover:underline"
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
        className="text-primary inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold hover:underline"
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
              {manageJobQuery.data && activeStatus !== "COMPLETED" && (
                <Button variant="outline" onClick={() => setEdit("edit")}>
                  Edit posting
                </Button>
              )}
              {activeStatus === "DRAFT" ? (
                <Button
                  size="sm"
                  onClick={() => setEdit("publish")}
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
                    onClick={() => setEdit("publish")}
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
                        : "Resolve every applied, shortlisted and selected candidate before completing the job"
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

      <div className="border-border bg-surface-muted/40 text-muted-foreground flex items-start gap-2.5 rounded-md border p-3 text-xs">
        <Info className="text-primary mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <span>
          Original application form fields lock once a job is published.
          {activeStatus === "CLOSED" && !completeAllowed
            ? " Resolve all active applications and offers before completing this drive."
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
                className="border-border bg-surface h-11 w-full rounded-md border px-3 text-sm"
              >
                <option value="">All statuses</option>
                <option value="APPLIED">APPLIED</option>
                <option value="SHORTLISTED">SHORTLISTED</option>
                <option value="REJECTED">REJECTED</option>
                <option value="SELECTED">SELECTED</option>
                <option value="WITHDRAWN">WITHDRAWN</option>
                <option value="PLACED">PLACED</option>
                <option value="OFFER_DECLINED">OFFER_DECLINED</option>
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
            <p className="text-muted-foreground py-6 text-center text-sm">
              No matching applicants found.
            </p>
          ) : (
            <div className="border-border overflow-x-auto rounded-md border">
              <table className="w-full text-left text-sm">
                <thead className="bg-surface-muted/60 text-muted-foreground text-xs uppercase">
                  <tr>
                    <th className="w-10 px-3 py-2.5">
                      <span className="sr-only">Select</span>
                    </th>
                    {applicantsQuery.data.columns.map((col) => (
                      <th key={col.key} className="px-3 py-2.5 font-semibold whitespace-nowrap">
                        {col.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-border divide-y">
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
                            className="accent-primary size-4"
                          />
                        </td>
                        {applicantsQuery.data.columns.map((col) => (
                          <td key={col.key} className="px-3 py-2.5 whitespace-nowrap tabular-nums">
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
            Choose students from the table or upload a registration list. <strong>SELECTED</strong>{" "}
            means company chosen (not confirmed <strong>PLACED</strong>).
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {invalidRegNosError ? (
            <div
              role="alert"
              className="border-danger/35 bg-danger-soft text-danger-soft-foreground space-y-1 rounded-md border p-3 text-xs"
            >
              <p className="font-semibold">
                Batch rejected (no changes applied). Invalid registration numbers for this stage:
              </p>
              <p className="font-mono">{invalidRegNosError.join(", ")}</p>
            </div>
          ) : null}

          <div className="flex flex-wrap items-center gap-3">
            <label className="border-border bg-surface hover:border-primary inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm font-medium">
              <Upload className="text-primary size-4" aria-hidden="true" />
              <span>Import Excel/CSV reg_nos</span>
              <input
                type="file"
                accept=".csv,.xlsx,.xls"
                className="sr-only"
                onChange={(e) => void handleFileUpload(e.target.files?.[0] ?? null)}
              />
            </label>
            <span className="text-muted-foreground text-xs">
              {activeRegNos.length} registration number(s) queued
            </span>
          </div>

          {uploadPreview ? (
            <div className="border-border bg-surface-muted/40 space-y-1 rounded-md border p-3 text-xs">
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

          <div className="bg-primary/5 rounded-lg p-3 text-sm">
            Selected ({activeRegNos.length}) {activeRegNos.join(", ")}{" "}
            <button
              className="text-primary"
              onClick={() => {
                setSelectedRegNos([]);
                setUploadPreview(null);
              }}
            >
              Clear all
            </button>
          </div>
          {candidates?.some((c) => c.blockedReasons.length > 0) && (
            <details className="text-sm">
              <summary className="cursor-pointer font-medium">
                Students blocked from progressing
              </summary>
              {candidates
                .filter((c) => c.blockedReasons.length)
                .map((c) => (
                  <p className="py-2" key={c.regNo}>
                    {c.name} · {c.regNo} — {c.blockedReasons.join(", ")}
                  </p>
                ))}
            </details>
          )}
          <div className="grid gap-3 sm:grid-cols-3">
            {actions.length ? (
              <>
                <Pick
                  label="Recruitment action"
                  value={action ? String(actions.indexOf(action)) : ""}
                  items={actions.map((x, i) => [i, x.label + " (" + x.regNos.length + ")"])}
                  onChange={(v) => {
                    const x = actions[Number(v)];
                    if (v && x) {
                      setTargetStatus(x.status as typeof targetStatus);
                      setTargetRoundId(String(x.roundId ?? ""));
                    }
                  }}
                />
                <Button
                  variant="outline"
                  disabled={!action?.regNos.length}
                  onClick={() => {
                    setUploadPreview(null);
                    setSelectedRegNos(action?.regNos ?? []);
                  }}
                >
                  Select eligible ({action?.regNos.length ?? 0})
                </Button>
                {!!action?.regNos.length && (
                  <details className="text-sm">
                    <summary>Eligible registrations</summary>
                    {action.regNos.join(", ")}
                  </details>
                )}
              </>
            ) : (
              <>
                <div className="space-y-1">
                  <Label htmlFor="bulk-status">Target status</Label>
                  <select
                    id="bulk-status"
                    value={targetStatus}
                    onChange={(e) =>
                      setTargetStatus(e.target.value as "SHORTLISTED" | "REJECTED" | "SELECTED")
                    }
                    className="border-border bg-surface h-11 w-full rounded-md border px-3 text-sm"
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
              </>
            )}
            <div className="flex items-end pb-2">
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={rejectRemaining}
                  onChange={(e) => setRejectRemaining(e.target.checked)}
                  className="accent-primary size-4"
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
            <Lock className="text-primary size-4" aria-hidden="true" />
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
                className="border-border h-4 w-4 rounded"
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
                    editClosesAt: editClosesAtDraft
                      ? new Date(editClosesAtDraft).toISOString()
                      : null,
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
              <BellRing className="text-primary size-4" aria-hidden="true" />
              Request additional info update
            </CardTitle>
            <CardDescription>
              Prompt all active applicants to submit an extra field after applying.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {questions.map((q, i) => {
              const modify = (patch: Partial<ApplicationFieldConfig>) =>
                setQuestions(questions.map((x, j) => (i === j ? { ...x, ...patch } : x)));
              return (
                <div
                  className="border-border grid gap-3 rounded-lg border p-3 sm:grid-cols-2"
                  key={i}
                >
                  <Pick
                    label="Question type"
                    empty="Short text"
                    value={
                      q.source === "biodata"
                        ? "bio:" + q.field
                        : q.type === "text"
                          ? ""
                          : (q.type ?? "")
                    }
                    items={[
                      ...(forms?.customTypes ?? ["text", "textarea", "number", "url"])
                        .filter((t) => t !== "text")
                        .map((t) => [t, t] as const),
                      ...(forms?.biodataFields ?? []).map(
                        (f) => ["bio:" + f.field, "Profile · " + f.label] as const,
                      ),
                    ]}
                    onChange={(v) =>
                      modify(
                        v.startsWith("bio:")
                          ? {
                              source: "biodata",
                              field: v.slice(4),
                              type: undefined,
                              options: undefined,
                            }
                          : {
                              source: "custom",
                              field: undefined,
                              type: (v || "text") as ApplicationFieldConfig["type"],
                              options: undefined,
                            },
                      )
                    }
                  />
                  <label>
                    Question
                    <Input value={q.label} onChange={(e) => modify({ label: e.target.value })} />
                  </label>
                  {["select", "radio", "multiselect"].includes(q.type ?? "") && (
                    <label>
                      Choices, separated by commas
                      <Input
                        value={q.options?.join(",") ?? ""}
                        onChange={(e) => modify({ options: e.target.value.split(",") })}
                      />
                    </label>
                  )}
                  <label>
                    <input
                      type="checkbox"
                      checked={q.required}
                      onChange={(e) => modify({ required: e.target.checked })}
                    />{" "}
                    Required
                  </label>
                  <Button
                    variant="outline"
                    onClick={() => setQuestions(questions.filter((_, j) => i !== j))}
                  >
                    Remove
                  </Button>
                </div>
              );
            })}
            <div className="flex flex-wrap gap-3">
              <Button
                variant="outline"
                onClick={() =>
                  setQuestions([
                    ...questions,
                    {
                      source: "custom",
                      type: "text",
                      label: "",
                      id: "upd_" + crypto.randomUUID().replaceAll("-", ""),
                      required: true,
                    },
                  ])
                }
              >
                Add question
              </Button>
              <Button
                disabled={
                  !questions.length ||
                  questions.some((q) => !q.label.trim() || forms?.usedFieldIds.includes(q.id))
                }
                loading={requestUpdateMutation.isPending}
                onClick={async () => {
                  try {
                    await requestUpdateMutation.mutateAsync(
                      questions.map((q) => ({
                        ...q,
                        options: q.options?.map((t) => t.trim()).filter(Boolean),
                      })),
                    );
                    setQuestions([]);
                    toast.success("Request sent");
                  } catch (e) {
                    toast.error(isApiError(e) ? e.message : "Request failed");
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
            <Award className="text-primary size-4" aria-hidden="true" />
            Placements &amp; offer outcomes
          </CardTitle>
          <CardDescription>
            Confirm SELECTED candidates as PLACED or mark them OFFER_DECLINED. Confirmed placements:{" "}
            {placementsQuery.data?.totalPlacements ?? 0}.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {activeRegNos.map((id) => {
            const row = offers[id] ?? {};
            const change = (k: string, v: string) =>
              updateOffers({ ...offers, [id]: { ...row, [k]: v } });
            return (
              <details key={id}>
                <summary className="cursor-pointer">Offer details · {id}</summary>
                <div className="grid gap-3 sm:grid-cols-3">
                  {["ctc", "stipend", "location", "notes"].map((k) => (
                    <label key={k}>
                      {k.toUpperCase()}
                      <Input
                        type={k === "location" || k === "notes" ? "text" : "number"}
                        value={row[k] ?? ""}
                        onChange={(e) => change(k, e.target.value)}
                      />
                    </label>
                  ))}
                  <label>
                    <input
                      type="checkbox"
                      checked={row.unpaid === "yes"}
                      onChange={(e) => change("unpaid", e.target.checked ? "yes" : "")}
                    />{" "}
                    Unpaid internship
                  </label>
                </div>
              </details>
            );
          })}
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
                  setUploadPreview(null);
                  updateOffers({});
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
                      ctc: offers[regNo]?.unpaid
                        ? 0
                        : Number(offers[regNo]?.ctc || placementCtc) || undefined,
                      stipend: offers[regNo]?.unpaid
                        ? undefined
                        : Number(offers[regNo]?.stipend || placementStipend) || undefined,
                      placementDetails: {
                        location: offers[regNo]?.location,
                        notes: offers[regNo]?.notes,
                        unpaid: !!offers[regNo]?.unpaid,
                      },
                    })),
                  );
                  toast.success(`${res.confirmedCount} student(s) confirmed as PLACED`);
                  setSelectedRegNos([]);
                  setUploadPreview(null);
                  updateOffers({});
                } catch (error) {
                  toast.error(isApiError(error) ? error.message : "Could not confirm placements");
                }
              }}
            >
              Confirm PLACED ({activeRegNos.length})
            </Button>
          </div>

          {(placementsQuery.data?.rows.length ?? 0) > 0 ? (
            <div className="border-border space-y-2 border-t pt-3">
              <p className="text-muted-foreground text-xs font-semibold tracking-wide uppercase">
                Confirmed placement records
              </p>
              {placementsQuery.data!.rows.map((p) => (
                <div
                  key={p.placementId}
                  className="border-border flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2 text-sm"
                >
                  <span className="font-medium">
                    {p.regNo} {p.name ? `· ${p.name}` : ""}
                  </span>
                  <span className="text-muted-foreground text-xs">
                    {p.ctc !== null ? formatCtcAsLpa(p.ctc) : "—"} · {formatDate(p.placedAt, true)}{" "}
                    {p.stipend && " · Stipend ₹" + p.stipend}{" "}
                    {String(p.placementDetails?.location ?? "")}{" "}
                    {p.placementDetails?.unpaid === true && "Unpaid"}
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
            <FileSpreadsheet className="text-primary size-4" aria-hidden="true" />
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
              loading={applicantsImportMutation.isPending || placementsImportMutation.isPending}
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
                    rejectRemaining: importKind === "applicants" && rejectOthers,
                  });
                  showPreview(res);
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
            {importKind === "applicants" && (
              <label>
                <input
                  type="checkbox"
                  checked={rejectOthers}
                  onChange={(e) => {
                    reject(e.target.checked);
                    setExcelPreviewToken(null);
                    setExcelPreviewSummary(null);
                  }}
                />{" "}
                Reject other students at this stage
              </label>
            )}
            {excelPreviewToken && preview && (
              <div className="max-h-60 overflow-auto text-sm">
                {Object.entries(preview.counts ?? {}).map(([k, v]) => (
                  <b key={k}>
                    {k} {v} ·{" "}
                  </b>
                ))}
                {preview.rejectedRemaining?.length ? (
                  <p className="text-danger">
                    Will also reject {preview.rejectedRemaining.join(", ")}
                  </p>
                ) : null}
                {preview.rows?.map((r) => (
                  <p key={r.regNo}>
                    {r.regNo} · {r.status} {r.roundId} {r.ctc} {r.stipend}
                  </p>
                ))}
              </div>
            )}
            {excelPreviewToken ? (
              <Button
                type="button"
                loading={applicantsImportMutation.isPending || placementsImportMutation.isPending}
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
                      rejectRemaining: importKind === "applicants" && rejectOthers,
                      previewToken: excelPreviewToken,
                    });
                    toast.success(
                      `Confirmed (${Object.values(res.counts ?? {}).reduce((a, b) => a + b, 0)} updated)`,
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
            <p className="bg-surface-muted text-foreground rounded-md p-3 text-xs">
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
