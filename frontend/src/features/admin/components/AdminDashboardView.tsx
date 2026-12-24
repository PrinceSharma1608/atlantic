"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Award,
  BarChart3,
  Briefcase,
  CheckCircle2,
  FileCheck2,
  Megaphone,
  Users,
} from "lucide-react";
import { StatCard } from "@/components/data/StatCard";
import { ErrorState } from "@/components/feedback/ErrorState";
import { CardListSkeleton, StatCardSkeleton } from "@/components/feedback/Skeletons";
import { TpoAccessDenied } from "@/components/feedback/TpoAccessDenied";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  useTpoDashboardV2Query,
  useTpoPlacementOptionsQuery,
} from "@/features/tpo/hooks/use-tpo-admin";
import { isApiError } from "@/lib/api/errors";
import { formatInrToLpa as formatCtcAsLpa } from "@/lib/utils/format";

/** TPO Overview wired to real GET /api/dash/tpo/ with filter controls and 403 Access Denied guard. */
export function AdminDashboardView() {
  const [batch, setBatch] = useState("");
  const [degreeId, setDegreeId] = useState("");
  const [programId, setProgramId] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  const filters = {
    ...(batch.trim() ? { batch: batch.trim() } : {}),
    ...(degreeId.trim() ? { degree_id: degreeId.trim() } : {}),
    ...(programId.trim() ? { program_id: programId.trim() } : {}),
    ...(fromDate ? { from_date: fromDate } : {}),
    ...(toDate ? { to_date: toDate } : {}),
  };

  const optionsQuery = useTpoPlacementOptionsQuery();
  const dashQuery = useTpoDashboardV2Query(filters);
  const degrees = optionsQuery.data?.degrees ?? [];
  const programs = (optionsQuery.data?.programs ?? []).filter(
    (p) => !degreeId || p.degreeId === Number(degreeId),
  );
  const batches = optionsQuery.data?.batches ?? [];

  if (dashQuery.isError && isApiError(dashQuery.error) && dashQuery.error.status === 403) {
    return (
      <div className="space-y-6">
        <PageHeader title="TPO Overview" description="Placement Cell Administration" />
        <TpoAccessDenied message={dashQuery.error.message} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="TPO Overview"
        description="Live placement metrics, drive pipeline, and department performance."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" asChild>
              <Link href="/admin/corrections">
                <FileCheck2 className="size-4" aria-hidden="true" />
                Corrections
              </Link>
            </Button>
            <Button variant="secondary" asChild>
              <Link href="/admin/reports">
                <BarChart3 className="size-4" aria-hidden="true" />
                Reports
              </Link>
            </Button>
            <Button asChild>
              <Link href="/admin/announcements">
                <Megaphone className="size-4" aria-hidden="true" />
                Announce
              </Link>
            </Button>
          </div>
        }
      />

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-semibold">Filters</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <div className="space-y-1">
              <Label htmlFor="tpo-f-batch" className="text-xs">
                Batch (Admission Year)
              </Label>
              <select
                id="tpo-f-batch"
                value={batch}
                onChange={(e) => setBatch(e.target.value)}
                className="h-11 w-full rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] px-3 text-sm text-[var(--fg)]"
              >
                <option value="">All batches</option>
                {batches.map((b) => (
                  <option key={b} value={String(b)}>
                    {b}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="tpo-f-degree" className="text-xs">
                Degree
              </Label>
              <select
                id="tpo-f-degree"
                value={degreeId}
                onChange={(e) => {
                  setDegreeId(e.target.value);
                  setProgramId("");
                }}
                className="h-11 w-full rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] px-3 text-sm text-[var(--fg)]"
              >
                <option value="">All degrees</option>
                {degrees.map((d) => (
                  <option key={d.degreeId} value={String(d.degreeId)}>
                    {d.degreeCode} — {d.degreeName}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="tpo-f-program" className="text-xs">
                Program
              </Label>
              <select
                id="tpo-f-program"
                value={programId}
                onChange={(e) => setProgramId(e.target.value)}
                className="h-11 w-full rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] px-3 text-sm text-[var(--fg)]"
              >
                <option value="">All programs</option>
                {programs.map((p) => (
                  <option key={p.programId} value={String(p.programId)}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="tpo-f-from" className="text-xs">
                From date
              </Label>
              <Input
                id="tpo-f-from"
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="tpo-f-to" className="text-xs">
                To date
              </Label>
              <Input
                id="tpo-f-to"
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {dashQuery.isPending ? (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCardSkeleton />
            <StatCardSkeleton />
            <StatCardSkeleton />
            <StatCardSkeleton />
          </div>
          <CardListSkeleton rows={3} />
        </div>
      ) : dashQuery.isError || !dashQuery.data ? (
        <ErrorState
          message="Could not load TPO dashboard metrics."
          requestId={isApiError(dashQuery.error) ? dashQuery.error.requestId : undefined}
          onRetry={() => void dashQuery.refetch()}
        />
      ) : (
        <>
          <details className="border-border bg-surface rounded-xl border p-4">
            <summary className="cursor-pointer font-semibold">
              Recruitment and verification breakdown
            </summary>
            <div className="grid gap-4 py-4 sm:grid-cols-3">
              {Object.entries({
                Students: dashQuery.data.students,
                Applications: dashQuery.data.applications,
                Verification: dashQuery.data.verification,
                "Per offer": dashQuery.data.offerPackages,
                Offers: dashQuery.data.multipleOfferStatistics,
              }).map(([name, row]) => (
                <section key={name}>
                  <strong>{name}</strong>
                  {Object.entries(row ?? {})
                    .filter(([, v]) => typeof v === "number" || typeof v === "string")
                    .map(([k, v]) => (
                      <div className="flex justify-between gap-2 text-sm" key={k}>
                        {k.replace(/([A-Z])/g, " $1")} <b>{String(v)}</b>
                      </div>
                    ))}
                </section>
              ))}
            </div>
            {dashQuery.data.multipleOfferStatistics.offerDistribution?.map((x, i) => (
              <p key={i}>
                {x.numberOfOffers} offers · {x.studentCount} students
              </p>
            ))}
            <h3 className="mt-3 font-semibold">Recent activity</h3>
            {dashQuery.data.recentRecruitmentActivity?.map((a, i) => (
              <p className="py-1 text-sm" key={i}>
                {a.companyName} · {a.regNo} · {a.status}
              </p>
            ))}
          </details>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard
              label="Total students"
              value={String(dashQuery.data.students.totalRegistered)}
              icon={Users}
            />
            <StatCard
              label="Verified profiles"
              value={String(dashQuery.data.students.totalVerified)}
              icon={CheckCircle2}
              tone="success"
            />
            <StatCard
              label="Placed students"
              value={`${dashQuery.data.students.totalPlaced} (${dashQuery.data.students.placementPercentage}%)`}
              icon={Award}
              tone="primary"
            />
            <StatCard
              label="Active drives"
              value={String(dashQuery.data.recruitment.activeJobs)}
              icon={Briefcase}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Highest CTC</CardDescription>
                <CardTitle className="text-xl tabular-nums">
                  {dashQuery.data.packages.highestCtc !== null
                    ? formatCtcAsLpa(dashQuery.data.packages.highestCtc)
                    : "—"}
                </CardTitle>
              </CardHeader>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Average CTC</CardDescription>
                <CardTitle className="text-xl tabular-nums">
                  {dashQuery.data.packages.averageCtc !== null
                    ? formatCtcAsLpa(dashQuery.data.packages.averageCtc)
                    : "—"}
                </CardTitle>
              </CardHeader>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Median CTC</CardDescription>
                <CardTitle className="text-xl tabular-nums">
                  {dashQuery.data.packages.medianCtc !== null
                    ? formatCtcAsLpa(dashQuery.data.packages.medianCtc)
                    : "—"}
                </CardTitle>
              </CardHeader>
            </Card>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Package distribution</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {dashQuery.data.packageDistribution.length === 0 ? (
                  <p className="text-sm text-[var(--fg-muted)]">No placement package data yet.</p>
                ) : (
                  dashQuery.data.packageDistribution.map((b, idx) => (
                    <div
                      key={b.range ?? b.bucket ?? String(idx)}
                      className="border-border flex items-center justify-between rounded-md border px-3 py-2 text-sm"
                    >
                      <span>{b.range ?? b.bucket}</span>
                      <span className="font-semibold tabular-nums">{b.count}</span>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Multi-offer &amp; monthly placements</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="border-border rounded-md border p-2.5">
                    <p className="text-muted-foreground text-xs">Confirmed offers</p>
                    <p className="text-lg font-bold tabular-nums">
                      {dashQuery.data.multipleOfferStatistics.totalConfirmedOffers}
                    </p>
                  </div>
                  <div className="border-border rounded-md border p-2.5">
                    <p className="text-muted-foreground text-xs">Single offer</p>
                    <p className="text-lg font-bold tabular-nums">
                      {dashQuery.data.multipleOfferStatistics.studentsWithSingleOffer}
                    </p>
                  </div>
                  <div className="border-border rounded-md border p-2.5">
                    <p className="text-muted-foreground text-xs">Multiple offers</p>
                    <p className="text-lg font-bold tabular-nums">
                      {dashQuery.data.multipleOfferStatistics.studentsWithMultipleOffers}
                    </p>
                  </div>
                </div>
                {dashQuery.data.monthlyPlacements.map((m) => (
                  <div
                    key={m.month}
                    className="bg-surface-muted flex items-center justify-between rounded-md px-3 py-1.5 text-xs"
                  >
                    <span>{m.month}</span>
                    <span className="font-semibold tabular-nums">
                      {m.placedStudents} placed ({m.confirmedOffers} offers)
                    </span>
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Department-wise performance</CardTitle>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-border text-muted-foreground border-b text-xs">
                    <th className="py-2 pr-4">Program</th>
                    <th className="py-2 pr-4">Students</th>
                    <th className="py-2 pr-4">Placed</th>
                    <th className="py-2 pr-4">Rate</th>
                    <th className="py-2 pr-4">Avg CTC</th>
                    <th className="py-2">Highest CTC</th>
                  </tr>
                </thead>
                <tbody>
                  {dashQuery.data.departmentWise.map((row, idx) => (
                    <tr
                      key={`${row.programId ?? "unassigned"}-${idx}`}
                      className="border-border/60 border-b"
                    >
                      <td className="py-2.5 pr-4 font-medium">
                        {row.degreeName ?? "—"} · {row.specialization ?? "General"}
                      </td>
                      <td className="py-2.5 pr-4 tabular-nums">{row.totalStudents}</td>
                      <td className="py-2.5 pr-4 tabular-nums">{row.placedStudents}</td>
                      <td className="py-2.5 pr-4 tabular-nums">{row.placementPercentage}%</td>
                      <td className="py-2.5 pr-4 tabular-nums">
                        {row.averageCtc !== null ? formatCtcAsLpa(row.averageCtc) : "—"}
                      </td>
                      <td className="py-2.5 tabular-nums">
                        {row.highestCtc !== null ? formatCtcAsLpa(row.highestCtc) : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
