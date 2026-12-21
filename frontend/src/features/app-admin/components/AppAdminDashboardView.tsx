"use client";

import Link from "next/link";
import { AlertCircle, Briefcase, CheckCircle2, MessageSquare, Users } from "lucide-react";
import { StatCard } from "@/components/data/StatCard";
import { ErrorState } from "@/components/feedback/ErrorState";
import { CardListSkeleton } from "@/components/feedback/Skeletons";
import { TpoAccessDenied } from "@/components/feedback/TpoAccessDenied";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useAppAdminDashboardQuery } from "@/features/app-admin/hooks/use-app-admin";
import { isApiError } from "@/lib/api/errors";
import { formatDate } from "@/lib/utils/date";

export function AppAdminDashboardView() {
  const query = useAppAdminDashboardQuery(true);

  if (query.isError && isApiError(query.error) && query.error.status === 403) {
    return (
      <div className="space-y-6">
        <PageHeader title="App Admin Dashboard" />
        <TpoAccessDenied message="Only staff_role=Admin accounts can open the App Admin dashboard." />
      </div>
    );
  }

  if (query.isPending) {
    return (
      <div className="space-y-6">
        <PageHeader title="App Admin Dashboard" />
        <CardListSkeleton rows={3} />
      </div>
    );
  }

  if (query.isError || !query.data) {
    return (
      <div className="space-y-6">
        <PageHeader title="App Admin Dashboard" />
        <ErrorState
          message="Could not load App Admin dashboard."
          requestId={isApiError(query.error) ? query.error.requestId : undefined}
          onRetry={() => void query.refetch()}
        />
      </div>
    );
  }

  const d = query.data;

  return (
    <div className="space-y-6">
      <PageHeader
        title="App Admin Dashboard"
        description={`Refreshed ${formatDate(d.generatedAt, true)}`}
        actions={
          <Button asChild>
            <Link href="/app-admin/feedback?type=ISSUE">
              <AlertCircle className="size-4" aria-hidden="true" />
              View Issues ({d.feedbackSummary.issues})
            </Link>
          </Button>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Total registrations" value={String(d.registrations.total)} icon={Users} />
        <StatCard
          label="Active students"
          value={String(d.registrations.students.active)}
          icon={CheckCircle2}
          tone="success"
        />
        <StatCard
          label="Placed students"
          value={`${d.recruitment.placedStudents} (${d.recruitment.placementRate}%)`}
          icon={Briefcase}
          tone="primary"
        />
        <StatCard
          label="Feedback & Issues"
          value={`${d.feedbackSummary.total} (${d.feedbackSummary.issues} issues)`}
          icon={MessageSquare}
          tone="warning"
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Students &amp; Staff breakdown</CardTitle>
            <CardDescription>Verified active students and staff role counts</CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-3 text-sm">
            <div className="rounded-md border border-border p-3">
              <p className="text-xs text-muted-foreground">Students (Active / Inactive)</p>
              <p className="mt-1 font-semibold tabular-nums">
                {d.registrations.students.active} / {d.registrations.students.inactive}
              </p>
            </div>
            <div className="rounded-md border border-border p-3">
              <p className="text-xs text-muted-foreground">Verified active w/ CGPA</p>
              <p className="mt-1 font-semibold tabular-nums">
                {d.registrations.students.verifiedActiveWithCgpa}
              </p>
            </div>
            <div className="rounded-md border border-border p-3">
              <p className="text-xs text-muted-foreground">New students (7d)</p>
              <p className="mt-1 font-semibold tabular-nums">
                {d.registrations.students.newLast7Days}
              </p>
            </div>
            <div className="rounded-md border border-border p-3">
              <p className="text-xs text-muted-foreground">Staff (TPO / HOD / Admin / Pending)</p>
              <p className="mt-1 font-semibold tabular-nums">
                {d.registrations.staff.tpo} / {d.registrations.staff.hod} /{" "}
                {d.registrations.staff.admin} / {d.registrations.staff.pendingRoleSelection}
              </p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Recruitment &amp; Pending Actions</CardTitle>
            <CardDescription>Live platform totals across drives</CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-3 text-sm">
            <div className="rounded-md border border-border p-3">
              <p className="text-xs text-muted-foreground">Total / Open Jobs</p>
              <p className="mt-1 font-semibold tabular-nums">
                {d.recruitment.totalJobs} / {d.recruitment.openJobs}
              </p>
            </div>
            <div className="rounded-md border border-border p-3">
              <p className="text-xs text-muted-foreground">Total Applications</p>
              <p className="mt-1 font-semibold tabular-nums">{d.recruitment.totalApplications}</p>
            </div>
            <div className="rounded-md border border-border p-3">
              <p className="text-xs text-muted-foreground">Selections Awaiting Confirm</p>
              <p className="mt-1 font-semibold tabular-nums">
                {d.recruitment.selectionsAwaitingConfirmation}
              </p>
            </div>
            <div className="rounded-md border border-border p-3">
              <p className="text-xs text-muted-foreground">Pending Corrections</p>
              <p className="mt-1 font-semibold tabular-nums">
                {d.recruitment.pendingProfileCorrections}
              </p>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
