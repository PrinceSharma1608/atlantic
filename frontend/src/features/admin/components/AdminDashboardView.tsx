"use client";

import Link from "next/link";
import { ArrowRight, CheckCircle2, Clock, FileSpreadsheet, ShieldAlert, Users } from "lucide-react";
import { motion } from "framer-motion";
import { StatCard } from "@/components/data/StatCard";
import { ComingSoonState } from "@/components/feedback/ComingSoonState";
import { ErrorState } from "@/components/feedback/ErrorState";
import { capabilities } from "@/lib/config/capabilities";
import { CardListSkeleton } from "@/components/feedback/Skeletons";
import { PageHeader } from "@/components/layout/PageHeader";
import { staggerContainer } from "@/components/motion/variants";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useAdminImportsQuery, useAdminStudentsQuery } from "@/features/admin/hooks/use-admin";
import { isApiError } from "@/lib/api/errors";
import { formatDate } from "@/lib/utils/date";

/** Reduced-scope TPO Overview linking academic Excel imports and the student directory. */
export function AdminDashboardView() {
  const allStudents = useAdminStudentsQuery({ page: 1, pageSize: 1 });
  const verifiedStudents = useAdminStudentsQuery({
    page: 1,
    pageSize: 1,
    profileVerified: "verified",
  });
  const flaggedStudents = useAdminStudentsQuery({
    page: 1,
    pageSize: 1,
    flagged: "flagged",
  });
  const importsQuery = useAdminImportsQuery();

  if (!capabilities.mockModules) {
    return (
      <div className="space-y-6">
        <PageHeader title="Placement Overview" description="TPO Administration" />
        <ComingSoonState
          title="TPO admin overview is coming soon"
          description="Placement cell metrics and imports will connect once admin backend endpoints are live."
        />
      </div>
    );
  }

  const isLoading =
    allStudents.isPending ||
    verifiedStudents.isPending ||
    flaggedStudents.isPending ||
    importsQuery.isPending;

  if (isLoading) {
    return <CardListSkeleton rows={4} />;
  }

  if (allStudents.isError) {
    return (
      <div className="space-y-6">
        <PageHeader title="TPO Overview" description="Manage academic records and student verification." />
        <ErrorState
          title="Could not load admin summary"
          message={
            isApiError(allStudents.error)
              ? allStudents.error.message
              : "Please retry in a moment."
          }
          requestId={isApiError(allStudents.error) ? allStudents.error.requestId : undefined}
          onRetry={() => void allStudents.refetch()}
        />
      </div>
    );
  }

  const totalCount = allStudents.data?.count ?? 0;
  const verifiedCount = verifiedStudents.data?.count ?? 0;
  const flaggedCount = flaggedStudents.data?.count ?? 0;
  const importsCount = importsQuery.data?.length ?? 0;
  const latestImport = importsQuery.data?.[0];

  return (
    <div className="space-y-6">
      <PageHeader
        title="TPO Overview"
        description="Placement Cell workspace for academic Excel imports and student verification."
        actions={
          <Button asChild>
            <Link href="/admin/imports">
              <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
              <span>Import academic sheet</span>
            </Link>
          </Button>
        }
      />

      <motion.section
        aria-label="Placement admin summary"
        variants={staggerContainer}
        initial="hidden"
        animate="show"
        className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4"
      >
        <StatCard
          label="Total Students"
          value={totalCount}
          icon={Users}
          hint="Enrolled records"
          href="/admin/students"
          tone="primary"
        />
        <StatCard
          label="Verified Profiles"
          value={verifiedCount}
          icon={CheckCircle2}
          hint="Academics confirmed"
          href="/admin/students?profile_verified=verified"
          tone="success"
        />
        <StatCard
          label="Flagged Records"
          value={flaggedCount}
          icon={ShieldAlert}
          hint="Needs review"
          href="/admin/students?flagged=flagged"
          tone="warning"
        />
        <StatCard
          label="Academic Imports"
          value={importsCount}
          icon={FileSpreadsheet}
          hint={latestImport ? `Last: ${formatDate(latestImport.createdAt)}` : "No uploads yet"}
          href="/admin/imports"
          tone="info"
        />
      </motion.section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card className="min-w-0">
          <CardHeader>
            <CardTitle>Academic Data Sync</CardTitle>
            <CardDescription>
              Upload university result spreadsheets mapping reg_no, cgpa, active_backlogs,
              total_backlogs, per-semester sgpa, and prior qualifications.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="rounded-sm border border-border bg-surface-muted/50 p-3.5 text-sm">
              <p className="font-medium text-foreground">
                Dry-run safety enabled
              </p>
              <p className="mt-1 text-muted-foreground">
                Every upload validates rows and previews changed values before anything commits to student profiles.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button asChild>
                <Link href="/admin/imports">
                  <span>Open Excel Import</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </Button>
              <Button asChild variant="secondary">
                <Link href="/admin/students">Browse Student Directory</Link>
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card className="min-w-0">
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle>Deferred Admin Modules</CardTitle>
              <Badge variant="neutral">Pending backend tables</Badge>
            </div>
            <CardDescription>
              Scoped modules queued until drive, applicant, and announcement database tables land.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="space-y-2.5 text-sm text-muted-foreground">
              {[
                "Drive Builder & Eligibility Rules (F4.4)",
                "Applicants Table & Shortlist Upload (F4.4)",
                "Announcements Composer (F4.5)",
                "Placement Analytics Charts (F4.6)",
              ].map((item) => (
                <li
                  key={item}
                  className="flex items-center gap-2.5 rounded-sm border border-border/70 bg-surface-muted/35 px-3 py-2"
                >
                  <Clock className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
