"use client";

import Link from "next/link";
import {
  ArrowRight,
  Bell,
  Briefcase,
  CalendarClock,
  CheckCircle2,
  Circle,
  FileCheck2,
  Sparkles,
} from "lucide-react";
import { motion } from "framer-motion";
import { StatCard } from "@/components/data/StatCard";
import { CompletenessRing } from "@/components/domain/CompletenessRing";
import { StatusBadge } from "@/components/domain/StatusBadge";
import { EmptyState } from "@/components/feedback/EmptyState";
import { ErrorState } from "@/components/feedback/ErrorState";
import { CardListSkeleton, StatCardSkeleton } from "@/components/feedback/Skeletons";
import { PageHeader } from "@/components/layout/PageHeader";
import { fadeUp, staggerContainer } from "@/components/motion/variants";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  useCompletenessQuery,
  useDashboardQuery,
  useRecentApplicationsQuery,
} from "@/features/home/hooks/use-dashboard";
import { isApiError } from "@/lib/api/errors";
import { formatDate, formatRelativeDate } from "@/lib/utils/date";

export interface HomeDashboardProps {
  firstName: string;
  todayLabel: string;
}

/** Student home dashboard powered by the single `/students/me/dashboard/` query. */
export function HomeDashboard({ firstName, todayLabel }: HomeDashboardProps) {
  const dashboard = useDashboardQuery();
  const completeness = useCompletenessQuery();
  const applications = useRecentApplicationsQuery();

  if (dashboard.isPending) {
    return (
      <div className="space-y-6">
        <PageHeader title={`Hi, ${firstName}`} description={todayLabel} />
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
          <StatCardSkeleton />
          <StatCardSkeleton />
          <StatCardSkeleton />
          <StatCardSkeleton />
        </div>
        <div className="grid gap-6 lg:grid-cols-2">
          <CardListSkeleton rows={3} />
          <CardListSkeleton rows={3} />
        </div>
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
            isApiError(dashboard.error)
              ? dashboard.error.message
              : "Please retry in a moment."
          }
          requestId={isApiError(dashboard.error) ? dashboard.error.requestId : undefined}
          onRetry={() => void dashboard.refetch()}
        />
      </div>
    );
  }

  const data = dashboard.data;
  const pct = completeness.data?.percent ?? 100;
  const missingItems = completeness.data?.items.filter((i) => !i.done) ?? [];
  const latestApplications = applications.data?.results.slice(0, 3) ?? [];

  const completenessCard =
    completeness.data && pct < 100 ? (
      <Card className="border-primary/30 bg-primary-soft/35">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <CompletenessRing percent={pct} />
            <div>
              <h2 className="text-base font-semibold text-foreground">Complete your profile</h2>
              <p className="text-sm text-muted-foreground">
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
          {completeness.data.items.map((item) => (
            <li key={item.key}>
              <Link
                href={item.href}
                className="flex min-h-10 items-center gap-2 rounded-sm border border-border bg-surface px-3 py-2 text-xs font-medium text-foreground transition-colors hover:border-primary/40"
              >
                {item.done ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-success" aria-hidden="true" />
                ) : (
                  <Circle className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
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

      {/* Mobile puts completeness prompt above stats; desktop places it after stats */}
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
            className="flex h-full items-center justify-between gap-3 rounded-md border border-border bg-surface p-4 shadow-card transition-colors hover:border-primary/40 md:p-5"
          >
            <div className="min-w-0">
              <span className="text-xs font-medium text-muted-foreground sm:text-sm">
                Profile Status
              </span>
              <div className="mt-2">
                <StatusBadge status={data.profileStatus} />
              </div>
              <p className="mt-1 text-xs text-muted-foreground">View checklist</p>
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
              <CardDescription>Deadlines, tests, and interviews in the next 7 days.</CardDescription>
            </div>
            <Link href="/calendar" className="text-xs font-semibold text-primary hover:underline">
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
              <ul className="divide-y divide-border">
                {data.upcoming.map((item, idx) => (
                  <li key={`${item.jobId}-${idx}`}>
                    <Link
                      href={`/jobs/${item.jobId}`}
                      className="flex min-h-12 items-center justify-between gap-3 py-3 text-sm transition-colors hover:text-primary"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-foreground">{item.title}</p>
                        <p className="text-xs text-muted-foreground capitalize">
                          {item.type} · {formatDate(item.at, true)}
                        </p>
                      </div>
                      <span className="shrink-0 rounded-pill bg-surface-muted px-2.5 py-1 text-xs font-medium text-muted-foreground tabular-nums">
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
                className="text-xs font-semibold text-primary hover:underline"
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
                  description="Explore open drives and apply with your primary resume."
                  action={{ label: "Browse drives", href: "/jobs" }}
                />
              ) : (
                <ul className="divide-y divide-border">
                  {latestApplications.map((app) => (
                    <li key={app.id}>
                      <Link
                        href="/applications"
                        className="flex min-h-12 items-center justify-between gap-3 py-3 transition-colors hover:bg-surface-muted/40"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-foreground">
                            {app.job.company.name} · {app.job.title}
                          </p>
                          <p className="text-xs text-muted-foreground">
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
                <ul className="divide-y divide-border">
                  {data.recentActivity.map((act) => (
                    <li
                      key={act.id}
                      className="flex items-center justify-between gap-3 py-2.5 text-sm"
                    >
                      <span className="min-w-0 truncate text-foreground">{act.text}</span>
                      <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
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
