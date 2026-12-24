"use client";
import { Pick, Choices } from "./Controls";
import { useTpoPlacementOptionsQuery, useTpoReportOptionsQuery } from "../hooks/use-tpo-admin";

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
  const [kind, setKind] = useState<"student" | "company">("student");
  const [placed, setPlaced] = useState("");
  const [selected, select] = useState<Record<string, (number | string)[]>>({});
  const options = useTpoPlacementOptionsQuery().data;
  const spec = useTpoReportOptionsQuery().data;
  const catalogs: Record<string, import("./Controls").Choice[]> = {
    batches: options?.batches.map((y) => [y, String(y)]) ?? [],
    graduation_years: options?.graduationYears.map((y) => [y, String(y)]) ?? [],
    degree_ids: options?.degrees.map((d) => [d.degreeId, d.degreeName]) ?? [],
    program_ids: options?.programs.map((p) => [p.programId, p.label]) ?? [],
    companies: options?.companies.map((x) => [x, x]) ?? [],
    job_ids: options?.jobs.map((j) => [j.jobId, j.label]) ?? [],
    job_types: options?.jobTypes.map((x) => [x, x]) ?? [],
    columns: spec?.columns.map((x) => [x, x.replaceAll("_", " ")]) ?? [],
  };
  const [minimum, min] = useState(""),
    [maximum, max] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [groupBy, setGroupBy] = useState("");
  const [report, setReport] = useState<TpoReportResponse | null>(null);

  const reportMutation = useTpoGenerateReportMutation();

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    const filters: TpoReportFilters = {};
    for (const [key, values] of Object.entries(selected))
      if (key !== "columns" && values.length) Object.assign(filters, { [key]: values });
    if (placed) filters.placement_status = placed;
    if (minimum) filters.min_ctc = Number(minimum);
    if (maximum) filters.max_ctc = Number(maximum);
    if (dateFrom) filters.date_from = dateFrom;
    if (dateTo) filters.date_to = dateTo;

    try {
      const res = await reportMutation.mutateAsync({
        filters,
        reportType: kind,
        columns: selected.columns?.map(String),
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

  if (
    reportMutation.isError &&
    isApiError(reportMutation.error) &&
    reportMutation.error.status === 403
  ) {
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
            <BarChart3 className="text-primary size-4" aria-hidden="true" />
            Report builder
          </CardTitle>
          <CardDescription>
            Choose a cohort, then narrow the results by placement or compensation.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleGenerate} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-3">
              <Pick
                label="Report"
                value={kind === "company" ? kind : ""}
                empty="Student"
                items={[["company", "Company"]]}
                onChange={(v) => {
                  setKind(v ? "company" : "student");
                  setPlaced("");
                  setGroupBy("");
                  setReport(null);
                }}
              />
              <Pick
                label="Placement status"
                value={placed}
                empty="All"
                items={
                  spec?.[kind].placementStatus.filter((x) => x !== "ALL").map((x) => [x, x]) ?? []
                }
                onChange={setPlaced}
              />
              <Pick
                label="Group by"
                value={groupBy}
                empty={kind === "company" ? "Company" : "None"}
                items={spec?.[kind].groupBy.map((x) => [x, x.replaceAll("_", " ")]) ?? []}
                onChange={setGroupBy}
              />
            </div>
            <div className="grid items-start gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {Object.entries(catalogs).map(([k, items]) => (
                <Choices
                  key={k}
                  label={k
                    .replace("_ids", "s")
                    .replaceAll("_", " ")
                    .replace(/^./, (c) => c.toUpperCase())}
                  items={items}
                  value={selected[k] ?? []}
                  onChange={(v) => select({ ...selected, [k]: v })}
                />
              ))}
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <label>
                Minimum CTC (INR)
                <Input
                  type="number"
                  min={0}
                  value={minimum}
                  onChange={(e) => min(e.target.value)}
                />
              </label>
              <label>
                Maximum CTC (INR)
                <Input
                  type="number"
                  min={minimum || 0}
                  value={maximum}
                  onChange={(e) => max(e.target.value)}
                />
              </label>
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

      <div className="grid gap-3 sm:grid-cols-2">
        {report &&
          [report.overallSummary, report.filteredSummary, ...report.groupedStatistics].map(
            (row, i) =>
              row && (
                <Card key={i} className="p-4">
                  <strong>{i === 0 ? "Overall" : i === 1 ? "Filtered" : "Group " + (i - 1)}</strong>
                  {Object.entries(row).map(([k, v]) => (
                    <div className="flex justify-between gap-2 text-sm" key={k}>
                      <span>{k.replaceAll("_", " ")}</span>
                      <b>{String(v ?? "—")}</b>
                    </div>
                  ))}
                </Card>
              ),
          )}
      </div>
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
              <p className="text-muted-foreground text-sm">No rows matched the selected filters.</p>
            ) : (
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-border text-muted-foreground border-b text-xs">
                    {columns.map((c) => (
                      <th key={c.key} className="py-2 pr-4 whitespace-nowrap">
                        {c.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {report.rows.map((row, idx) => (
                    <tr key={idx} className="border-border/60 border-b">
                      {columns.map((c) => (
                        <td key={c.key} className="py-2 pr-4 whitespace-nowrap">
                          {row[c.key] === null || row[c.key] === undefined
                            ? "—"
                            : String(row[c.key])}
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
