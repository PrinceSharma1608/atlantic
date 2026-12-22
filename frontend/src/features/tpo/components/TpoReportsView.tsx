"use client";

import { useState } from "react";
import { BarChart3, Download, FileSpreadsheet } from "lucide-react";
import { ErrorState } from "@/components/feedback/ErrorState";
import { TpoAccessDenied } from "@/components/feedback/TpoAccessDenied";
import { toast } from "@/components/feedback/toaster";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useTpoGenerateReportMutation } from "@/features/tpo/hooks/use-tpo-admin";
import { isApiError } from "@/lib/api/errors";
import { buildApplicantsCsv, buildApplicantsXlsxBytes } from "@/lib/utils/csv";
import type { TpoApplicantRow, TpoReportFilters, TpoReportResponse } from "@/types/domain";

export function TpoReportsView() {
  const [placedFilter, setPlacedFilter] = useState<"all" | "true" | "false">("all");
  const [minCgpa, setMinCgpa] = useState("");
  const [maxCgpa, setMaxCgpa] = useState("");
  const [batch, setBatch] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [groupBy, setGroupBy] = useState("");
  const [report, setReport] = useState<TpoReportResponse | null>(null);

  const reportMutation = useTpoGenerateReportMutation();

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    const filters: TpoReportFilters = {};
    if (placedFilter !== "all") filters.placed = placedFilter === "true";
    if (minCgpa.trim()) filters.min_cgpa = Number(minCgpa);
    if (maxCgpa.trim()) filters.max_cgpa = Number(maxCgpa);
    if (batch.trim()) filters.batch = Number(batch);
    if (dateFrom) filters.date_from = dateFrom;
    if (dateTo) filters.date_to = dateTo;

    try {
      const res = await reportMutation.mutateAsync({
        filters,
        groupBy: groupBy || null,
      });
      setReport(res);
      toast.success(`Report generated (${res.totalRows} row${res.totalRows === 1 ? "" : "s"})`);
    } catch (error) {
      if (!isApiError(error) || error.status !== 403) {
        toast.error(isApiError(error) ? error.message : "Could not generate report");
      }
    }
  };

  if (reportMutation.isError && isApiError(reportMutation.error) && reportMutation.error.status === 403) {
    return (
      <div className="space-y-6">
        <PageHeader title="Placement Reports" />
        <TpoAccessDenied message={reportMutation.error.message} />
      </div>
    );
  }

  const columns =
    report && report.rows.length > 0
      ? Object.keys(report.rows[0]!).map((k) => ({ key: k, label: k }))
      : [];

  const handleExportXlsx = () => {
    if (!report || report.rows.length === 0) return;
    const bytes = buildApplicantsXlsxBytes(columns, report.rows as TpoApplicantRow[]);
    const blob = new Blob([new Uint8Array(bytes)], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `atlantic-placement-report.xlsx`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportCsv = () => {
    if (!report || report.rows.length === 0) return;
    const csv = buildApplicantsCsv(columns, report.rows as TpoApplicantRow[]);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `atlantic-placement-report.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Placement Reports"
        description="Build custom placement & academic reports and export formula-safe spreadsheets."
      />

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <BarChart3 className="size-4 text-primary" aria-hidden="true" />
            Report builder
          </CardTitle>
          <CardDescription>Filter by placement status, CGPA, and graduation batch.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleGenerate} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
              <div className="space-y-1.5">
                <Label htmlFor="rep-placed">Placement status</Label>
                <select
                  id="rep-placed"
                  value={placedFilter}
                  onChange={(e) => setPlacedFilter(e.target.value as "all" | "true" | "false")}
                  className="h-11 w-full rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] px-3 text-sm text-[var(--fg)]"
                >
                  <option value="all">All students</option>
                  <option value="true">Placed only</option>
                  <option value="false">Unplaced only</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="rep-min-cgpa">Min CGPA</Label>
                <Input
                  id="rep-min-cgpa"
                  inputMode="decimal"
                  placeholder="e.g. 7.0"
                  value={minCgpa}
                  onChange={(e) => setMinCgpa(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="rep-max-cgpa">Max CGPA</Label>
                <Input
                  id="rep-max-cgpa"
                  inputMode="decimal"
                  placeholder="e.g. 10.0"
                  value={maxCgpa}
                  onChange={(e) => setMaxCgpa(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="rep-batch">Batch (Grad year)</Label>
                <Input
                  id="rep-batch"
                  inputMode="numeric"
                  placeholder="e.g. 2028"
                  value={batch}
                  onChange={(e) => setBatch(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="rep-group">Group by</Label>
                <select
                  id="rep-group"
                  value={groupBy}
                  onChange={(e) => setGroupBy(e.target.value)}
                  className="h-11 w-full rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] px-3 text-sm text-[var(--fg)]"
                >
                  <option value="">None</option>
                  <option value="degree">Degree</option>
                  <option value="program">Program</option>
                  <option value="batch">Batch</option>
                </select>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="space-y-1.5">
                <Label htmlFor="rep-date-from">Placed from</Label>
                <Input
                  id="rep-date-from"
                  type="date"
                  value={dateFrom}
                  onChange={(e) => setDateFrom(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="rep-date-to">Placed to</Label>
                <Input
                  id="rep-date-to"
                  type="date"
                  value={dateTo}
                  onChange={(e) => setDateTo(e.target.value)}
                />
              </div>
            </div>

            <div className="flex justify-end">
              <Button type="submit" loading={reportMutation.isPending}>
                Generate report
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {reportMutation.isError ? (
        <ErrorState
          message="Could not generate report."
          requestId={isApiError(reportMutation.error) ? reportMutation.error.requestId : undefined}
        />
      ) : null}

      {report ? (
        <Card>
          <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="text-base">Report results ({report.totalRows})</CardTitle>
              <CardDescription>
                {Object.entries(report.summary)
                  .map(([k, v]) => `${k}: ${String(v)}`)
                  .join(" · ")}
              </CardDescription>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={report.rows.length === 0}
                onClick={handleExportCsv}
              >
                <Download className="size-3.5" aria-hidden="true" />
                Export CSV
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={report.rows.length === 0}
                onClick={handleExportXlsx}
              >
                <FileSpreadsheet className="size-3.5" aria-hidden="true" />
                Export XLSX
              </Button>
            </div>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            {report.rows.length === 0 ? (
              <p className="text-sm text-muted-foreground">No rows matched the selected filters.</p>
            ) : (
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-border text-xs text-muted-foreground">
                    {columns.map((c) => (
                      <th key={c.key} className="py-2 pr-4 whitespace-nowrap">
                        {c.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {report.rows.map((row, idx) => (
                    <tr key={idx} className="border-b border-border/60">
                      {columns.map((c) => (
                        <td key={c.key} className="py-2 pr-4 whitespace-nowrap">
                          {row[c.key] === null || row[c.key] === undefined ? "—" : String(row[c.key])}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
