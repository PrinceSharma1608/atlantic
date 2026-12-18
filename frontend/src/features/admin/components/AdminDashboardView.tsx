"use client";

import { useState } from "react";
import Link from "next/link";
import { Award, BarChart3, Briefcase, CheckCircle2, FileCheck2, Megaphone, Users } from "lucide-react";
import { StatCard } from "@/components/data/StatCard";
import { ErrorState } from "@/components/feedback/ErrorState";
import { CardListSkeleton, StatCardSkeleton } from "@/components/feedback/Skeletons";
import { TpoAccessDenied } from "@/components/feedback/TpoAccessDenied";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useTpoDashboardV2Query } from "@/features/tpo/hooks/use-tpo-admin";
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

  const dashQuery = useTpoDashboardV2Query(filters);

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
                Batch (Grad Year)
              </Label>
              <Input
                id="tpo-f-batch"
                inputMode="numeric"
                placeholder="e.g. 2028"
                value={batch}
                onChange={(e) => setBatch(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="tpo-f-degree" className="text-xs">
                Degree ID
              </Label>
              <Input
                id="tpo-f-degree"
                inputMode="numeric"
                placeholder="Optional"
                value={degreeId}
                onChange={(e) => setDegreeId(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="tpo-f-program" className="text-xs">
                Program ID
              </Label>
              <Input
                id="tpo-f-program"
                inputMode="numeric"
                placeholder="Optional"
                value={programId}
                onChange={(e) => setProgramId(e.target.value)}
              />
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
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard
              label="Total students"
              value={String(dashQuery.data.kpis.totalStudents)}
              icon={Users}
            />
            <StatCard
              label="Verified profiles"
              value={String(dashQuery.data.kpis.verifiedProfiles)}
              icon={CheckCircle2}
              tone="success"
            />
            <StatCard
              label="Placed students"
              value={`${dashQuery.data.kpis.placedStudents} (${dashQuery.data.kpis.placementRate}%)`}
              icon={Award}
              tone="primary"
            />
            <StatCard
              label="Active drives"
              value={String(dashQuery.data.kpis.activeDrives)}
              icon={Briefcase}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Highest CTC</CardDescription>
                <CardTitle className="text-xl tabular-nums">
                  {dashQuery.data.kpis.highestCtc !== null
                    ? formatCtcAsLpa(dashQuery.data.kpis.highestCtc)
                    : "—"}
                </CardTitle>
              </CardHeader>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Average CTC</CardDescription>
                <CardTitle className="text-xl tabular-nums">
                  {dashQuery.data.kpis.averageCtc !== null
                    ? formatCtcAsLpa(dashQuery.data.kpis.averageCtc)
                    : "—"}
                </CardTitle>
              </CardHeader>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Median CTC</CardDescription>
                <CardTitle className="text-xl tabular-nums">
                  {dashQuery.data.kpis.medianCtc !== null
                    ? formatCtcAsLpa(dashQuery.data.kpis.medianCtc)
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
                  dashQuery.data.packageDistribution.map((b) => (
                    <div
                      key={b.bucket}
                      className="flex items-center justify-between rounded-md border border-border px-3 py-2 text-sm"
                    >
                      <span>{b.bucket}</span>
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
                  <div className="rounded-md border border-border p-2.5">
                    <p className="text-xs text-muted-foreground">1 offer</p>
                    <p className="text-lg font-bold tabular-nums">
                      {dashQuery.data.multiOfferStats.singleOffer}
                    </p>
                  </div>
                  <div className="rounded-md border border-border p-2.5">
                    <p className="text-xs text-muted-foreground">2 offers</p>
                    <p className="text-lg font-bold tabular-nums">
                      {dashQuery.data.multiOfferStats.twoOffers}
                    </p>
                  </div>
                  <div className="rounded-md border border-border p-2.5">
                    <p className="text-xs text-muted-foreground">3+ offers</p>
                    <p className="text-lg font-bold tabular-nums">
                      {dashQuery.data.multiOfferStats.threeOrMoreOffers}
                    </p>
                  </div>
                </div>
                {dashQuery.data.monthlyPlacements.map((m) => (
                  <div
                    key={m.month}
                    className="flex items-center justify-between rounded-md bg-surface-muted px-3 py-1.5 text-xs"
                  >
                    <span>{m.month}</span>
                    <span className="font-semibold tabular-nums">{m.count} placed</span>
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
                  <tr className="border-b border-border text-xs text-muted-foreground">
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
                    <tr key={`${row.degreeCode}-${idx}`} className="border-b border-border/60">
                      <td className="py-2.5 pr-4 font-medium">
                        {row.degreeCode} · {row.specialization}
                      </td>
                      <td className="py-2.5 pr-4 tabular-nums">{row.totalStudents}</td>
                      <td className="py-2.5 pr-4 tabular-nums">{row.placedStudents}</td>
                      <td className="py-2.5 pr-4 tabular-nums">{row.placementRate}%</td>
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
