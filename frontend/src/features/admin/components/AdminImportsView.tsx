"use client";

import { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  History,
  Info,
  RefreshCw,
  UploadCloud,
} from "lucide-react";
import { ResponsiveTable, type ResponsiveColumn } from "@/components/data/ResponsiveTable";
import { ComingSoonState } from "@/components/feedback/ComingSoonState";
import { EmptyState } from "@/components/feedback/EmptyState";
import { capabilities } from "@/lib/config/capabilities";
import { ErrorState } from "@/components/feedback/ErrorState";
import { toast } from "@/components/feedback/toaster";
import { PageHeader } from "@/components/layout/PageHeader";
import { Stepper, type StepItem } from "@/components/ui/Stepper";
import { FileDropzone } from "@/components/ui/FileDropzone";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { StatusBadge } from "@/components/domain/StatusBadge";
import { useAdminImportsQuery, useUploadAcademicsMutation } from "@/features/admin/hooks/use-admin";
import { isApiError } from "@/lib/api/errors";
import { MAX_IMPORT_BYTES } from "@/lib/config/constants";
import { formatDate } from "@/lib/utils/date";
import type {
  AcademicImportCommitResult,
  AcademicImportDryRun,
  AcademicImportError,
  AcademicImportHistoryItem,
  AcademicImportMappedRow,
  AcademicImportRowChange,
} from "@/types/domain";

const IMPORT_STEPS: StepItem[] = [
  { id: "upload", title: "Upload sheet", description: "Select .xlsx or .csv" },
  { id: "preview", title: "Dry-run preview", description: "Inspect errors & changes" },
  { id: "confirm", title: "Committed", description: "Records synced" },
];

const EXPECTED_COLUMNS = [
  "reg_no",
  "cgpa",
  "active_backlogs",
  "total_backlogs",
  "sem1_sgpa … sem8_sgpa",
  "10th_institution / board / percentage / cgpa / scale / verified",
  "12th_institution / board / percentage / cgpa / scale / verified",
] as const;

const SAMPLE_CSV = [
  "reg_no,cgpa,active_backlogs,total_backlogs,sem1_sgpa,sem2_sgpa,sem3_sgpa,sem4_sgpa,10th_institution,10th_board,10th_percentage,12th_institution,12th_board,12th_percentage",
  "2400000001,8.82,0,0,9.12,8.65,8.48,9.02,Delhi Public School Jaipur,CBSE,93.6,Delhi Public School Jaipur,CBSE,88.2",
  "2400000002,8.75,0,0,8.80,8.70,8.65,8.85,Delhi Public School Jaipur,CBSE,91.1,Delhi Public School Jaipur,CBSE,86.8",
].join("\n");

function downloadSampleTemplate() {
  const blob = new Blob([SAMPLE_CSV], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "muj_academics_import_template.csv";
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

/** F4.2 TPO Excel / CSV import workflow with mandatory dry-run validation before commit. */
export function AdminImportsView() {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [dryRunResult, setDryRunResult] = useState<AcademicImportDryRun | null>(null);
  const [commitResult, setCommitResult] = useState<AcademicImportCommitResult | null>(null);

  const importsQuery = useAdminImportsQuery();
  const uploadMutation = useUploadAcademicsMutation();

  if (!capabilities.mockModules) {
    return (
      <div className="space-y-6">
        <PageHeader title="Academic Imports" description="Upload official university results" />
        <ComingSoonState
          title="Academic Excel import is coming soon"
          description="Bulk academic uploads will be enabled here once the backend import endpoint ships."
        />
      </div>
    );
  }

  const currentStep = commitResult ? 2 : dryRunResult ? 1 : 0;

  const handleRunDryRun = async () => {
    if (!selectedFile) return;
    try {
      const response = await uploadMutation.mutateAsync({ file: selectedFile, dryRun: true });
      if (response.dryRun) {
        setDryRunResult(response);
        setCommitResult(null);
        toast.info(
          "Dry-run validation complete",
          `${response.rowsValid} valid, ${response.rowsInvalid} with errors. Confirm to save.`,
        );
      }
    } catch (error) {
      toast.error("Dry-run check failed", {
        description: isApiError(error) ? error.message : "Could not parse spreadsheet.",
        requestId: isApiError(error) ? error.requestId : undefined,
      });
    }
  };

  const handleConfirmCommit = async () => {
    if (!selectedFile || !dryRunResult || dryRunResult.rowsValid === 0) return;
    try {
      const response = await uploadMutation.mutateAsync({ file: selectedFile, dryRun: false });
      if (!response.dryRun) {
        setCommitResult(response);
        toast.success(
          "Academic import committed",
          `Updated ${response.rowsUpdated} student records (Import #${response.importId}).`,
        );
      }
    } catch (error) {
      toast.error("Could not commit import", {
        description: isApiError(error) ? error.message : "Import commit failed.",
        requestId: isApiError(error) ? error.requestId : undefined,
      });
    }
  };

  const resetWizard = () => {
    setSelectedFile(null);
    setDryRunResult(null);
    setCommitResult(null);
  };

  const errorColumns: ResponsiveColumn<AcademicImportError>[] = [
    {
      key: "row",
      header: "Row",
      cell: (err) => <span className="font-mono text-xs font-semibold tabular-nums">#{err.row}</span>,
    },
    {
      key: "regNo",
      header: "reg_no",
      cell: (err) => <span className="font-mono text-xs">{err.regNo ?? "—"}</span>,
    },
    {
      key: "column",
      header: "Column",
      cell: (err) => <Badge variant="neutral">{err.column ?? "row"}</Badge>,
    },
    {
      key: "message",
      header: "Error",
      cell: (err) => <span className="text-sm text-danger">{err.message}</span>,
    },
  ];

  const changeColumns: ResponsiveColumn<AcademicImportRowChange>[] = [
    {
      key: "regNo",
      header: "reg_no",
      cell: (ch) => <span className="font-mono text-xs font-semibold">{ch.regNo}</span>,
    },
    {
      key: "field",
      header: "Field",
      cell: (ch) => <Badge variant="neutral">{ch.field}</Badge>,
    },
    {
      key: "previous",
      header: "Current",
      cell: (ch) => (
        <span className="text-xs text-muted-foreground tabular-nums">
          {ch.previous === null ? "—" : String(ch.previous)}
        </span>
      ),
    },
    {
      key: "next",
      header: "New value",
      cell: (ch) => (
        <span className="text-xs font-semibold text-foreground tabular-nums">
          {ch.next === null ? "—" : String(ch.next)}
        </span>
      ),
    },
  ];

  const mappedColumnsList: ResponsiveColumn<AcademicImportMappedRow>[] = [
    {
      key: "regNo",
      header: "reg_no",
      cell: (r) => <span className="font-mono text-xs font-semibold">{r.regNo}</span>,
    },
    {
      key: "cgpa",
      header: "CGPA",
      cell: (r) => <span className="font-medium tabular-nums">{r.cgpa ?? "—"}</span>,
    },
    {
      key: "backlogs",
      header: "Backlogs (Act / Tot)",
      cell: (r) => (
        <span className="text-xs tabular-nums">
          {r.activeBacklogs} / {r.totalBacklogs}
        </span>
      ),
    },
    {
      key: "sgpa",
      header: "Semester SGPA",
      cell: (r) => (
        <span className="text-xs text-muted-foreground tabular-nums">
          {r.semesters.length > 0
            ? r.semesters.map((s) => `S${s.semester}: ${s.sgpa}`).join(", ")
            : "Unchanged"}
        </span>
      ),
    },
    {
      key: "qualifications",
      header: "Qualifications",
      cell: (r) => (
        <span className="text-xs text-muted-foreground">
          {r.qualifications.length > 0
            ? r.qualifications
                .map(
                  (q) =>
                    `${q.type} (${q.board}${q.percentage !== null ? ` ${q.percentage}%` : ""})`,
                )
                .join(" · ")
            : "Unchanged"}
        </span>
      ),
    },
  ];

  const historyColumns: ResponsiveColumn<AcademicImportHistoryItem>[] = [
    {
      key: "fileName",
      header: "File",
      cell: (item) => (
        <div className="min-w-0">
          <p className="truncate font-semibold text-foreground">{item.fileName}</p>
          <p className="text-xs text-muted-foreground">By {item.uploadedBy}</p>
        </div>
      ),
    },
    {
      key: "rows",
      header: "Updated / Total",
      cell: (item) => (
        <span className="text-xs font-medium tabular-nums">
          {item.rowsUpdated} / {item.rowsTotal} rows
        </span>
      ),
    },
    {
      key: "errors",
      header: "Errors",
      cell: (item) => (
        <span className="text-xs text-muted-foreground tabular-nums">{item.errorsCount}</span>
      ),
    },
    {
      key: "status",
      header: "Status",
      cell: (item) => (
        <StatusBadge
          status={item.status === "completed" ? "done" : item.status === "partial" ? "pending" : "failed"}
          label={
            item.status === "completed"
              ? "Completed"
              : item.status === "partial"
                ? "Partial"
                : "Failed"
          }
        />
      ),
    },
    {
      key: "createdAt",
      header: "Imported at",
      cell: (item) => (
        <span className="text-xs text-muted-foreground tabular-nums">
          {formatDate(item.createdAt, true)}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Academic Excel Import"
        description="Upload university ERP result sheets. Every import runs a non-committing dry-run check first."
        actions={
          <Button type="button" variant="secondary" size="sm" onClick={downloadSampleTemplate}>
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>Download CSV template</span>
          </Button>
        }
      />

      <Stepper steps={IMPORT_STEPS} currentStep={currentStep} />

      {currentStep === 0 ? (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <FileSpreadsheet className="h-5 w-5 text-primary" aria-hidden="true" />
              <span>Upload Academic Result Sheet</span>
            </CardTitle>
            <CardDescription>
              Nothing is saved to student profiles until you review the dry-run summary and confirm.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <FileDropzone
              file={selectedFile}
              onFileChange={setSelectedFile}
              accept=".xlsx,.xls,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
              allowedExtensions={[".xlsx", ".xls", ".csv"]}
              invalidTypeMessage="Please upload an Excel (.xlsx, .xls) or CSV (.csv) file."
              maxBytes={MAX_IMPORT_BYTES}
              label="Upload Excel or CSV file (.xlsx, .xls, .csv — max 5 MB)"
            />

            <div className="rounded-sm border border-border bg-surface-muted/40 p-4">
              <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                Supported schema columns
              </p>
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {EXPECTED_COLUMNS.map((col) => (
                  <Badge key={col} variant="neutral">
                    {col}
                  </Badge>
                ))}
              </div>
            </div>

            <div className="flex justify-end">
              <Button
                type="button"
                disabled={!selectedFile}
                loading={uploadMutation.isPending}
                onClick={() => void handleRunDryRun()}
              >
                <UploadCloud className="h-4 w-4" aria-hidden="true" />
                <span>Run dry-run preview</span>
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {currentStep === 1 && dryRunResult ? (
        <div className="space-y-5">
          <div className="flex items-start gap-2.5 rounded-md border border-warning/40 bg-warning-soft p-3.5 text-sm text-warning-soft-foreground md:hidden">
            <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              Prefer reviewing large multi-column spreadsheet previews on a desktop screen before confirming.
            </span>
          </div>

          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle>Dry-Run Preview: {dryRunResult.fileName}</CardTitle>
                  <CardDescription>
                    No database changes have been written yet. Review validation results and confirm below.
                  </CardDescription>
                </div>
                <Badge variant={dryRunResult.rowsInvalid > 0 ? "warning" : "success"}>
                  {dryRunResult.rowsInvalid > 0 ? "Warnings / row errors found" : "Ready to commit"}
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-sm border border-border bg-surface-muted/40 p-3">
                  <p className="text-xs text-muted-foreground">Total rows</p>
                  <p className="mt-1 text-xl font-bold text-foreground tabular-nums">
                    {dryRunResult.rowsTotal}
                  </p>
                </div>
                <div className="rounded-sm border border-border bg-success-soft/50 p-3">
                  <p className="text-xs text-muted-foreground">Valid rows</p>
                  <p className="mt-1 text-xl font-bold text-success tabular-nums">
                    {dryRunResult.rowsValid}
                  </p>
                </div>
                <div className="rounded-sm border border-border bg-danger-soft/50 p-3">
                  <p className="text-xs text-muted-foreground">Row errors</p>
                  <p className="mt-1 text-xl font-bold text-danger tabular-nums">
                    {dryRunResult.rowsInvalid}
                  </p>
                </div>
                <div className="rounded-sm border border-border bg-surface-muted/40 p-3">
                  <p className="text-xs text-muted-foreground">Field changes</p>
                  <p className="mt-1 text-xl font-bold text-foreground tabular-nums">
                    {dryRunResult.changes.length}
                  </p>
                </div>
              </div>

              {dryRunResult.mappedColumns.length > 0 ? (
                <div>
                  <p className="mb-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                    Detected columns
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {dryRunResult.mappedColumns.map((col) => (
                      <Badge key={col} variant="neutral">
                        {col}
                      </Badge>
                    ))}
                  </div>
                </div>
              ) : null}

              {dryRunResult.errors.length > 0 ? (
                <div className="space-y-2">
                  <div className="flex items-center gap-2 text-sm font-semibold text-danger">
                    <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>Row-level validation errors ({dryRunResult.errors.length})</span>
                  </div>
                  <ResponsiveTable
                    columns={errorColumns}
                    data={dryRunResult.errors}
                    keyExtractor={(e) => `${e.row}-${e.column ?? "row"}-${e.message}`}
                    caption="Row-level spreadsheet errors"
                    emptyState={
                      <EmptyState
                        icon={CheckCircle2}
                        title="No errors"
                        description="All rows passed schema validation."
                      />
                    }
                  />
                </div>
              ) : null}

              {dryRunResult.changes.length > 0 ? (
                <div className="space-y-2">
                  <p className="text-sm font-semibold text-foreground">
                    Proposed field diffs ({dryRunResult.changes.length})
                  </p>
                  <ResponsiveTable
                    columns={changeColumns}
                    data={dryRunResult.changes}
                    keyExtractor={(c) => `${c.regNo}-${c.field}-${String(c.next)}`}
                    caption="Proposed academic field updates"
                    emptyState={
                      <EmptyState
                        icon={Info}
                        title="No value changes"
                        description="Uploaded rows match existing values."
                      />
                    }
                  />
                </div>
              ) : null}

              {dryRunResult.previewRows.length > 0 ? (
                <div className="space-y-2">
                  <p className="text-sm font-semibold text-foreground">
                    Mapped student records ({dryRunResult.previewRows.length})
                  </p>
                  <ResponsiveTable
                    columns={mappedColumnsList}
                    data={dryRunResult.previewRows}
                    keyExtractor={(r) => r.regNo}
                    caption="Mapped student academic rows"
                    emptyState={
                      <EmptyState
                        icon={FileSpreadsheet}
                        title="No valid rows"
                        description="Fix row errors before committing."
                      />
                    }
                  />
                </div>
              ) : null}

              <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border pt-4">
                <Button
                  type="button"
                  variant="secondary"
                  disabled={uploadMutation.isPending}
                  onClick={resetWizard}
                >
                  Choose different file
                </Button>
                <Button
                  type="button"
                  disabled={dryRunResult.rowsValid === 0}
                  loading={uploadMutation.isPending}
                  onClick={() => void handleConfirmCommit()}
                >
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  <span>Confirm &amp; commit valid rows</span>
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      ) : null}

      {currentStep === 2 && commitResult ? (
        <Card className="border-success/40 bg-success-soft/25">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-foreground">
              <CheckCircle2 className="h-5 w-5 text-success" aria-hidden="true" />
              <span>Academic Records Committed</span>
            </CardTitle>
            <CardDescription>
              Import #{commitResult.importId} completed for {commitResult.fileName}.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap items-center justify-between gap-4">
            <p className="text-sm text-foreground">
              Updated <strong>{commitResult.rowsUpdated}</strong> of {commitResult.rowsTotal} student
              records on {formatDate(commitResult.createdAt, true)}.
            </p>
            <Button type="button" onClick={resetWizard}>
              Upload another sheet
            </Button>
          </CardContent>
        </Card>
      ) : null}

      <section aria-label="Import history" className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 font-display text-lg font-semibold text-foreground">
            <History className="h-5 w-5 text-primary" aria-hidden="true" />
            <span>Import history</span>
          </h2>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            loading={importsQuery.isFetching}
            onClick={() => void importsQuery.refetch()}
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            <span>Refresh</span>
          </Button>
        </div>

        {importsQuery.isError ? (
          <ErrorState
            message={
              isApiError(importsQuery.error)
                ? importsQuery.error.message
                : "Could not load import history."
            }
            requestId={isApiError(importsQuery.error) ? importsQuery.error.requestId : undefined}
            onRetry={() => void importsQuery.refetch()}
          />
        ) : (
          <ResponsiveTable
            columns={historyColumns}
            data={importsQuery.data ?? []}
            keyExtractor={(item) => item.id}
            loading={importsQuery.isPending}
            caption="Previous academic spreadsheet imports"
            emptyState={
              <EmptyState
                icon={History}
                title="No imports recorded yet"
                description="Committed academic spreadsheet uploads will be logged here."
              />
            }
          />
        )}
      </section>
    </div>
  );
}
