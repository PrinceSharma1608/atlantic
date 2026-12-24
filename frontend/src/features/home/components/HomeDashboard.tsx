"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import {
  ArrowRight,
  Bell,
  Briefcase,
  CalendarClock,
  CheckCircle2,
  Circle,
  FileCheck2,
  GraduationCap,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { StatCard } from "@/components/data/StatCard";
import { CompletenessRing } from "@/components/domain/CompletenessRing";
import { StatusBadge } from "@/components/domain/StatusBadge";
import { EmptyState } from "@/components/feedback/EmptyState";
import { ErrorState } from "@/components/feedback/ErrorState";
import { CardListSkeleton } from "@/components/feedback/Skeletons";
import { PageHeader } from "@/components/layout/PageHeader";
import { fadeUp, staggerContainer } from "@/components/motion/variants";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  useDashboardQuery,
  useRecentApplicationsQuery,
  useStudentDashboardV2Query,
} from "@/features/home/hooks/use-dashboard";
import {
  useAcademicDetailsQuery,
  usePersonalDetailsQuery,
  useQualificationsQuery,
  useResumesQuery,
} from "@/features/profile/hooks/use-profile";
import { isApiError } from "@/lib/api/errors";
import { computeProfileCompleteness } from "@/lib/biodata/completeness";
import { capabilities } from "@/lib/config/capabilities";
import { formatDate, formatRelativeDate } from "@/lib/utils/date";
import {
  formatDecimal,
  formatInrToLpa as formatCtcAsLpa,
  toFiniteNumber,
} from "@/lib/utils/format";
import { deriveProfileStatus } from "@/types/domain";

export interface HomeDashboardProps {
  firstName: string;
  todayLabel: string;
  completedKeys?: string[];
}

/** Student home dashboard: real-backed biodata overview in live mode, full mocked modules in MSW mode. */
export function HomeDashboard({ firstName, todayLabel, completedKeys }: HomeDashboardProps) {
  const personalQuery = usePersonalDetailsQuery(!completedKeys);
  const academicQuery = useAcademicDetailsQuery(!completedKeys);
  const qualsQuery = useQualificationsQuery(!completedKeys);
  const resumesQuery = useResumesQuery(!completedKeys);

  const dashboard = useDashboardQuery();
  const applications = useRecentApplicationsQuery();
  const studentDashV2 = useStudentDashboardV2Query(!capabilities.mockModules);

  const overview = completedKeys ? studentDashV2 : academicQuery;
  const completeness = computeProfileCompleteness({
    completedKeys,
    personal: personalQuery.data,
    academic: academicQuery.data,
    qualifications: qualsQuery.data ?? [],
    resumes: resumesQuery.data ?? [],
    fileManagerReady: capabilities.fileManager,
  });

  const pct = completeness.percent;
  const missingItems = completeness.items.filter((i) => !i.done);

  // Real backend mode (no mocked dashboard/jobs/applications endpoints)
  if (!capabilities.mockModules) {
    if ((!completedKeys && personalQuery.isPending) || overview.isPending) {
      return (
        <div className="space-y-6">
          <PageHeader title={`Hi, ${firstName}`} description={todayLabel} />
          <CardListSkeleton />
        </div>
      );
    }

    if ((!completedKeys && personalQuery.isError) || overview.isError) {
      const err = overview.error ?? personalQuery.error;
      return (
        <div className="space-y-6">
          <PageHeader title={`Hi, ${firstName}`} description={todayLabel} />
          <ErrorState
            title="Could not load your Atlantic overview"
            message={isApiError(err) ? err.message : "Please retry in a moment."}
            requestId={isApiError(err) ? err.requestId : undefined}
            onRetry={() => {
              if (!completedKeys) void personalQuery.refetch();
              void overview.refetch();
            }}
          />
        </div>
      );
    }

    const academic =
      completedKeys && studentDashV2.data
        ? {
            ...studentDashV2.data.academicPerformance,
            profileVerified: studentDashV2.data.verification.profileVerified ?? 0,
            verifiedAt: studentDashV2.data.verification.verifiedAt,
          }
        : academicQuery.data;
    const status = deriveProfileStatus(academic);
    const semesters = [...(academic?.semesterResults ?? [])].sort(
      (a, b) => a.semester - b.semester,
    );

    return (
      <div className="space-y-6">
        <PageHeader
          title={`Hi, ${firstName}`}
          description={todayLabel}
          actions={
            <Button asChild>
              <Link href="/profile">
                <span>View profile</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </Button>
          }
        />

        <div className="grid gap-6 lg:grid-cols-2">
          <Card className="border-primary/30 bg-primary-soft/20">
            <CardHeader className="flex-row items-center justify-between gap-4">
              <div>
                <CardTitle>Profile completeness</CardTitle>
                <CardDescription>
                  {completeness.completedCount} of {completeness.totalCount} mandatory items saved
                </CardDescription>
              </div>
              <CompletenessRing percent={pct} />
            </CardHeader>
            <CardContent className="space-y-3">
              <ul className="grid gap-2 sm:grid-cols-2">
                {completeness.items.map((item) => (
                  <li key={item.key}>
                    <Link
                      href={item.href}
                      className="border-border bg-surface text-foreground hover:border-primary/40 flex min-h-10 items-center gap-2 rounded-sm border px-3 py-2 text-xs font-medium transition-colors"
                    >
                      {item.done ? (
                        <CheckCircle2
                          className="text-success h-4 w-4 shrink-0"
                          aria-hidden="true"
                        />
                      ) : (
                        <Circle
                          className="text-muted-foreground h-4 w-4 shrink-0"
                          aria-hidden="true"
                        />
                      )}
                      <span className={item.done ? "text-muted-foreground line-through" : ""}>
                        {item.label}
                      </span>
                    </Link>
                  </li>
                ))}
                {!capabilities.fileManager ? (
                  <li>
                    <Link
                      href="/profile#qualifications"
                      className="border-border bg-surface/60 text-muted-foreground hover:border-primary/40 flex min-h-10 items-center gap-2 rounded-sm border border-dashed px-3 py-2 text-xs font-medium transition-colors"
                    >
                      <Circle
                        className="text-muted-foreground h-4 w-4 shrink-0"
                        aria-hidden="true"
                      />
                      <span>Documents &amp; marksheets (pending · coming soon)</span>
                    </Link>
                  </li>
                ) : null}
              </ul>
            </CardContent>
          </Card>

          <div className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <ShieldCheck className="text-primary h-5 w-5" aria-hidden="true" />
                  Verification status
                </CardTitle>
                <CardDescription>
                  Official record status maintained by the Placement Cell.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground text-sm">Status</span>
                  <StatusBadge status={status} />
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground text-sm">Official CGPA</span>
                  <span className="text-sm font-semibold tabular-nums">
                    {toFiniteNumber(academic?.cgpa) !== null
                      ? formatDecimal(academic?.cgpa)
                      : "Awaiting official calculation"}
                  </span>
                </div>
                {academic?.verifiedAt ? (
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground text-sm">Verified at</span>
                    <span className="text-muted-foreground text-xs">
                      {formatDate(academic.verifiedAt)}
                    </span>
                  </div>
                ) : null}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex-row items-center justify-between gap-2">
                <div>
                  <CardTitle className="flex items-center gap-2">
                    <GraduationCap className="text-primary h-5 w-5" aria-hidden="true" />
                    Semester SGPAs
                  </CardTitle>
                  <CardDescription>Recorded semester performance.</CardDescription>
                </div>
                <Link
                  href="/profile#semesters"
                  className="text-primary text-xs font-semibold hover:underline"
                >
                  Manage
                </Link>
              </CardHeader>
              <CardContent>
                {semesters.length === 0 ? (
                  <p className="text-muted-foreground text-sm">
                    No semester SGPAs recorded yet.{" "}
                    <Link href="/profile#semesters" className="text-primary hover:underline">
                      Add SGPAs
                    </Link>
                  </p>
                ) : (
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {semesters.map((s) => (
                      <div
                        key={s.semester}
                        className="border-border bg-surface-muted/40 rounded-sm border px-3 py-2"
                      >
                        <p className="text-muted-foreground text-[11px]">Sem {s.semester}</p>
                        <p className="text-sm font-semibold tabular-nums">
                          {toFiniteNumber(s.sgpa) !== null ? formatDecimal(s.sgpa) : "—"}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </div>

        {studentDashV2.isPending ? (
          <CardListSkeleton rows={2} />
        ) : studentDashV2.data ? (
          <div className="grid gap-6 lg:grid-cols-2">
            <Card className="space-y-3 p-5">
              <CardTitle>Next steps</CardTitle>
              {!studentDashV2.data.pendingActions?.length &&
                !studentDashV2.data.upcomingRounds?.length && (
                  <p>No pending tasks or upcoming rounds.</p>
                )}
              {studentDashV2.data.pendingActions?.map((a, i) => (
                <Link
                  className="border-border text-primary block border-t pt-2 text-sm"
                  key={i}
                  href={a.jobId ? "/applications/" + a.jobId : "/profile"}
                >
                  {a.title} {a.companyName} →
                </Link>
              ))}
              {studentDashV2.data.upcomingRounds?.map((r) => (
                <Link className="block text-sm" key={r.jobId} href={"/applications/" + r.jobId}>
                  {r.companyName} · {r.roundName} · {formatDate(r.date, true)}
                </Link>
              ))}
            </Card>
            <Card className="space-y-3 p-5">
              <CardTitle>Academic overview</CardTitle>
              <p>
                CGPA {studentDashV2.data.academicPerformance.cgpa ?? "—"} ·{" "}
                {studentDashV2.data.verification.profileVerified
                  ? "Verified"
                  : "Pending verification"}
              </p>
              <p>
                Verified qualifications{" "}
                {studentDashV2.data.verification.verifiedQualifications ?? 0} /{" "}
                {studentDashV2.data.verification.totalQualifications ?? 0}
              </p>
              <p>
                {studentDashV2.data.jobStatistics?.eligibleJobs ?? 0} eligible jobs ·{" "}
                {studentDashV2.data.jobStatistics?.ineligibleJobs ?? 0} ineligible
              </p>
            </Card>
            <Card>
              <CardHeader className="flex-row items-center justify-between">
                <div>
                  <CardTitle className="flex items-center gap-2">
                    <Briefcase className="text-primary h-4 w-4" aria-hidden="true" />
                    Recommended drives ({studentDashV2.data.recommendedJobs.length})
                  </CardTitle>
                  <CardDescription>Open placement drives matched to your profile</CardDescription>
                </div>
                <Button variant="ghost" size="sm" asChild>
                  <Link href="/jobs">View all</Link>
                </Button>
              </CardHeader>
              <CardContent>
                {studentDashV2.data.recommendedJobs.length === 0 ? (
                  <EmptyState
                    icon={Briefcase}
                    title="No open drives right now"
                    description="Check the jobs board for upcoming announcements."
                  />
                ) : (
                  <div className="space-y-2.5">
                    {studentDashV2.data.recommendedJobs.map((job) => (
                      <Link
                        key={job.jobId}
                        href={`/jobs/${job.jobId}`}
                        className="border-border hover:bg-surface-muted flex items-center justify-between gap-3 rounded-md border p-3 transition"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold">{job.jobTitle}</p>
                          <p className="text-muted-foreground truncate text-xs">
                            {job.companyName}
                            {job.ctc !== null ? ` · ${formatCtcAsLpa(job.ctc)}` : ""}
                          </p>
                        </div>
                        {job.closesAt ? (
                          <span className="text-muted-foreground shrink-0 text-xs">
                            Closes {formatDate(job.closesAt)}
                          </span>
                        ) : null}
                      </Link>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex-row items-center justify-between">
                <div>
                  <CardTitle className="flex items-center gap-2">
                    <CalendarClock className="text-primary h-4 w-4" aria-hidden="true" />
                    Deadlines &amp; placements
                  </CardTitle>
                  <CardDescription>
                    {studentDashV2.data.placementOffers.length > 0
                      ? `${studentDashV2.data.placementOffers.length} confirmed offer(s)${
                          studentDashV2.data.studentOverview.highestCtc !== null
                            ? ` · Highest ${formatCtcAsLpa(studentDashV2.data.studentOverview.highestCtc)}`
                            : ""
                        }`
                      : "Upcoming drive deadlines and recent activity"}
                  </CardDescription>
                </div>
                <Button variant="ghost" size="sm" asChild>
                  <Link href="/applications">Applications</Link>
                </Button>
              </CardHeader>
              <CardContent className="space-y-3">
                {studentDashV2.data.upcomingDeadlines.map((d) => (
                  <Link
                    key={d.jobId}
                    href={`/jobs/${d.jobId}`}
                    className="border-border hover:bg-surface-muted flex items-center justify-between gap-3 rounded-md border p-3 text-sm"
                  >
                    <span className="truncate font-medium">
                      {d.companyName} · {d.jobTitle}
                    </span>
                    <span className="text-warning-soft-foreground shrink-0 text-xs">
                      {formatRelativeDate(d.closesAt)}
                    </span>
                  </Link>
                ))}
                {studentDashV2.data.recentActivity.slice(0, 3).map((act, idx) => (
                  <div
                    key={`${act.type}-${idx}`}
                    className="bg-surface-muted/60 flex items-center justify-between gap-3 rounded-md px-3 py-2 text-xs"
                  >
                    <span className="truncate">
                      {act.title ??
                        [act.companyName, act.jobTitle, act.status].filter(Boolean).join(" · ")}
                    </span>
                    <span className="text-muted-foreground shrink-0">
                      {(act.timestamp ?? act.at) && formatRelativeDate((act.timestamp ?? act.at)!)}
                    </span>
                  </div>
                ))}
                {studentDashV2.data.upcomingDeadlines.length === 0 &&
                studentDashV2.data.recentActivity.length === 0 ? (
                  <p className="text-muted-foreground text-sm">No upcoming deadlines right now.</p>
                ) : null}
              </CardContent>
            </Card>
          </div>
        ) : null}
      </div>
    );
  }

  // Mocked full dashboard mode
  if (dashboard.isPending) {
    return (
      <div className="space-y-6">
        <PageHeader title={`Hi, ${firstName}`} description={todayLabel} />
        <CardListSkeleton />
      </div>
    );
  }

  if (dashboard.isError) {
    return (
      <div className="space-y-6">
        <PageHeader title={`Hi, ${firstName}`} description={todayLabel} />
        <ErrorState
          title="Could not load your placement overview"
          message={
            isApiError(dashboard.error) ? dashboard.error.message : "Please retry in a moment."
          }
          requestId={isApiError(dashboard.error) ? dashboard.error.requestId : undefined}
          onRetry={() => void dashboard.refetch()}
        />
      </div>
    );
  }

  const data = dashboard.data;
  const latestApplications = applications.data?.results.slice(0, 3) ?? [];

  const completenessCard =
    pct < 100 ? (
      <Card className="border-primary/30 bg-primary-soft/35">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <CompletenessRing percent={pct} />
            <div>
              <h2 className="text-foreground text-base font-semibold">Complete your profile</h2>
              <p className="text-muted-foreground text-sm">
                Finish {missingItems.length}{" "}
                {missingItems.length === 1 ? "remaining item" : "remaining items"} to stay ready for
                shortlists.
              </p>
            </div>
          </div>
          <Button asChild size="sm">
            <Link href={missingItems[0]?.href ?? "/profile"}>
              <span>Finish setup</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </Button>
        </div>

        <ul className="mt-4 grid gap-2 sm:grid-cols-2">
          {completeness.items.map((item) => (
            <li key={item.key}>
              <Link
                href={item.href}
                className="border-border bg-surface text-foreground hover:border-primary/40 flex min-h-10 items-center gap-2 rounded-sm border px-3 py-2 text-xs font-medium transition-colors"
              >
                {item.done ? (
                  <CheckCircle2 className="text-success h-4 w-4 shrink-0" aria-hidden="true" />
                ) : (
                  <Circle className="text-muted-foreground h-4 w-4 shrink-0" aria-hidden="true" />
                )}
                <span className={item.done ? "text-muted-foreground line-through" : ""}>
                  {item.label}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </Card>
    ) : null;

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Hi, ${firstName}`}
        description={todayLabel}
        actions={
          <Button asChild>
            <Link href="/jobs">
              <Briefcase className="h-4 w-4" aria-hidden="true" />
              <span>Browse drives</span>
            </Link>
          </Button>
        }
      />

      {completenessCard ? <div className="lg:hidden">{completenessCard}</div> : null}

      <motion.section
        aria-label="Placement summary"
        variants={staggerContainer}
        initial="hidden"
        animate="show"
        className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4"
      >
        <StatCard
          label="Active Drives"
          value={data.activeDrives}
          icon={Briefcase}
          hint="Currently open"
          href="/jobs?status=open"
          tone="primary"
        />
        <StatCard
          label="Applications"
          value={data.applications}
          icon={FileCheck2}
          hint="Submitted drives"
          href="/applications"
          tone="info"
        />
        <StatCard
          label="Unread Alerts"
          value={data.unreadNotifications}
          icon={Bell}
          hint={data.unreadNotifications > 0 ? "Needs attention" : "All caught up"}
          href="/notifications?status=new"
          tone="warning"
        />
        <motion.div variants={fadeUp}>
          <Link
            href="/profile"
            className="border-border bg-surface shadow-card hover:border-primary/40 flex h-full items-center justify-between gap-3 rounded-md border p-4 transition-colors md:p-5"
          >
            <div className="min-w-0">
              <span className="text-muted-foreground text-xs font-medium sm:text-sm">
                Profile Status
              </span>
              <div className="mt-2">
                <StatusBadge status={data.profileStatus} />
              </div>
              <p className="text-muted-foreground mt-1 text-xs">View checklist</p>
            </div>
            <CompletenessRing percent={pct} size={52} />
          </Link>
        </motion.div>
      </motion.section>

      {completenessCard ? <div className="hidden lg:block">{completenessCard}</div> : null}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card className="min-w-0">
          <CardHeader className="flex-row items-center justify-between gap-2">
            <div>
              <CardTitle>Up next</CardTitle>
              <CardDescription>
                Deadlines, tests, and interviews in the next 7 days.
              </CardDescription>
            </div>
            <Link href="/calendar" className="text-primary text-xs font-semibold hover:underline">
              Calendar
            </Link>
          </CardHeader>
          <CardContent>
            {data.upcoming.length === 0 ? (
              <EmptyState
                icon={CalendarClock}
                title="Nothing scheduled yet"
                description="Upcoming deadlines and interview slots will appear here."
                action={{ label: "Browse drives", href: "/jobs" }}
              />
            ) : (
              <ul className="divide-border divide-y">
                {data.upcoming.map((item, idx) => (
                  <li key={`${item.jobId}-${idx}`}>
                    <Link
                      href={`/jobs/${item.jobId}`}
                      className="hover:text-primary flex min-h-12 items-center justify-between gap-3 py-3 text-sm transition-colors"
                    >
                      <div className="min-w-0">
                        <p className="text-foreground truncate font-semibold">{item.title}</p>
                        <p className="text-muted-foreground text-xs capitalize">
                          {item.type} · {formatDate(item.at, true)}
                        </p>
                      </div>
                      <span className="rounded-pill bg-surface-muted text-muted-foreground shrink-0 px-2.5 py-1 text-xs font-medium tabular-nums">
                        {formatRelativeDate(item.at)}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <div className="min-w-0 space-y-6">
          <Card className="min-w-0">
            <CardHeader className="flex-row items-center justify-between gap-2">
              <div>
                <CardTitle>Application status</CardTitle>
                <CardDescription>Your latest 3 placement applications.</CardDescription>
              </div>
              <Link
                href="/applications"
                className="text-primary text-xs font-semibold hover:underline"
              >
                View all
              </Link>
            </CardHeader>
            <CardContent>
              {applications.isPending ? (
                <CardListSkeleton rows={2} />
              ) : applications.isError ? (
                <ErrorState
                  message="Could not load recent applications."
                  onRetry={() => void applications.refetch()}
                />
              ) : latestApplications.length === 0 ? (
                <EmptyState
                  icon={Sparkles}
                  title="No applications yet"
                  description="Explore open drives and apply with your resume."
                  action={{ label: "Browse drives", href: "/jobs" }}
                />
              ) : (
                <ul className="divide-border divide-y">
                  {latestApplications.map((app) => (
                    <li key={app.id}>
                      <Link
                        href="/applications"
                        className="hover:bg-surface-muted/40 flex min-h-12 items-center justify-between gap-3 py-3 transition-colors"
                      >
                        <div className="min-w-0">
                          <p className="text-foreground truncate text-sm font-semibold">
                            {app.job.company.name} · {app.job.title}
                          </p>
                          <p className="text-muted-foreground text-xs">
                            {app.currentStage ?? "Application received"}
                          </p>
                        </div>
                        <StatusBadge status={app.status} />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Recent activity</CardTitle>
              <CardDescription>Latest updates across your drives and profile.</CardDescription>
            </CardHeader>
            <CardContent>
              {data.recentActivity.length === 0 ? (
                <EmptyState
                  icon={Briefcase}
                  title="No activity yet"
                  description="Apply to an eligible drive to start tracking milestones here."
                  action={{ label: "Browse drives", href: "/jobs" }}
                />
              ) : (
                <ul className="divide-border divide-y">
                  {data.recentActivity.map((act) => (
                    <li
                      key={act.id}
                      className="flex items-center justify-between gap-3 py-2.5 text-sm"
                    >
                      <span className="text-foreground min-w-0 truncate">{act.text}</span>
                      <span className="text-muted-foreground shrink-0 text-xs tabular-nums">
                        {formatRelativeDate(act.at)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
