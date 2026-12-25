"use client";
import { useMarkSeen } from "@/components/layout/StudentActivity";

import { useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Briefcase, MousePointerClick, Search } from "lucide-react";
import { m } from "framer-motion";
import { JobCard } from "@/components/domain/JobCard";
import { ComingSoonState } from "@/components/feedback/ComingSoonState";
import { EmptyState } from "@/components/feedback/EmptyState";
import { ErrorState } from "@/components/feedback/ErrorState";
import { CardListSkeleton } from "@/components/feedback/Skeletons";
import { PageHeader } from "@/components/layout/PageHeader";
import { staggerContainer } from "@/components/motion/variants";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { usePlacementJobsQuery } from "@/features/jobs/hooks/use-jobs";
import { useDebounce } from "@/hooks/use-debounce";
import { useMediaQuery } from "@/hooks/use-media-query";
import { isApiError } from "@/lib/api/errors";
import { capabilities } from "@/lib/config/capabilities";
import { JobDetailView } from "./JobDetailView";

/**
 * Student Placement Drives directory backed by GET /placements/jobs/.
 * - >= lg: two-pane master-detail
 * - < lg: card list routing to `/jobs/[id]`
 */
export function JobsExplorer() {
  if (!capabilities.placementJobs) {
    return (
      <div className="space-y-6">
        <PageHeader title="Placement Drives" description="Explore campus placement opportunities" />
        <ComingSoonState
          title="Placement drives are coming soon"
          description="Check back for openings from the placement cell."
        />
      </div>
    );
  }
  return <JobsExplorerInner />;
}

function JobsExplorerInner() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const isLargeDesktop = useMediaQuery("(min-width: 1024px)", true);

  const urlQ = searchParams.get("q") ?? "";
  const urlWindow = searchParams.get("status") ?? "";
  const urlSelected = Number.parseInt(searchParams.get("selected") ?? "0", 10) || null;

  const [searchInput, setSearchInput] = useState(urlQ);
  const [visibleCount, setVisibleCount] = useState(20);
  const debouncedSearch = useDebounce(searchInput, 250);

  const jobsQuery = usePlacementJobsQuery();
  useMarkSeen(
    "jobs",
    jobsQuery.data?.jobs
      .filter((j) => j.status === "PUBLISHED")
      .map((j) => j.jobId)
      .join(","),
  );

  const updateUrlParams = (updates: Record<string, string | null>) => {
    const next = new URLSearchParams(searchParams.toString());
    for (const [k, v] of Object.entries(updates)) {
      if (!v) next.delete(k);
      else next.set(k, v);
    }
    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };

  const allJobs = useMemo(() => jobsQuery.data?.jobs ?? [], [jobsQuery.data]);
  const filteredJobs = useMemo(() => {
    const needle = debouncedSearch.trim().toLowerCase();
    return allJobs.filter((job) => {
      if (urlWindow === "open" && !job.isApplicationOpen) return false;
      if (urlWindow === "closed" && job.isApplicationOpen) return false;
      if (needle) {
        const hay =
          `${job.companyName} ${job.jobTitle} ${JSON.stringify(job.jobDetails)}`.toLowerCase();
        if (!hay.includes(needle)) return false;
      }
      return true;
    });
  }, [allJobs, debouncedSearch, urlWindow]);

  const activeSelectedId = useMemo(() => {
    if (urlSelected && filteredJobs.some((j) => j.jobId === urlSelected)) {
      return urlSelected;
    }
    return filteredJobs[0]?.jobId ?? null;
  }, [filteredJobs, urlSelected]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Placement Drives"
        description={
          jobsQuery.data
            ? `${filteredJobs.length} drive${filteredJobs.length === 1 ? "" : "s"} matching your view`
            : "Browse published campus placement drives"
        }
      />

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-[220px] flex-1">
          <Search
            className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
            aria-hidden="true"
          />
          <Input
            aria-label="Search placement drives"
            placeholder="Search company, role, or location..."
            value={searchInput}
            onChange={(e) => {
              setSearchInput(e.target.value);
              updateUrlParams({ q: e.target.value.trim() || null });
            }}
            className="pl-9"
          />
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant={urlWindow === "" ? "primary" : "outline"}
            onClick={() => updateUrlParams({ status: null })}
          >
            All ({allJobs.length})
          </Button>
          <Button
            type="button"
            size="sm"
            variant={urlWindow === "open" ? "primary" : "outline"}
            onClick={() => updateUrlParams({ status: "open" })}
          >
            Open ({allJobs.filter((j) => j.isApplicationOpen).length})
          </Button>
          <Button
            type="button"
            size="sm"
            variant={urlWindow === "closed" ? "primary" : "outline"}
            onClick={() => updateUrlParams({ status: "closed" })}
          >
            Closed ({allJobs.filter((j) => !j.isApplicationOpen).length})
          </Button>
        </div>
      </div>

      {jobsQuery.isPending ? (
        <CardListSkeleton rows={4} />
      ) : jobsQuery.isError ? (
        <ErrorState
          message={isApiError(jobsQuery.error) ? jobsQuery.error.message : "Failed to load drives."}
          requestId={isApiError(jobsQuery.error) ? jobsQuery.error.requestId : undefined}
          onRetry={() => void jobsQuery.refetch()}
        />
      ) : filteredJobs.length === 0 ? (
        <EmptyState
          icon={Briefcase}
          title="No matching placement drives"
          description="Try clearing your search or status filter."
          action={
            urlQ || urlWindow
              ? {
                  label: "Reset filters",
                  onClick: () => {
                    setSearchInput("");
                    updateUrlParams({ q: null, status: null });
                  },
                }
              : undefined
          }
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-[minmax(320px,420px)_1fr] lg:items-start">
          <m.div
            variants={staggerContainer}
            initial="hidden"
            animate="show"
            className="space-y-3"
          >
            {filteredJobs.slice(0, visibleCount).map((job) => (
              <JobCard
                key={job.jobId}
                job={job}
                selected={isLargeDesktop && activeSelectedId === job.jobId}
                href={isLargeDesktop ? undefined : `/jobs/${job.jobId}`}
                onSelect={
                  isLargeDesktop
                    ? (chosen) => updateUrlParams({ selected: String(chosen.jobId) })
                    : undefined
                }
              />
            ))}
            {filteredJobs.length > visibleCount ? (
              <Button
                type="button"
                variant="secondary"
                className="w-full"
                onClick={() => setVisibleCount((c) => c + 20)}
              >
                Show more ({filteredJobs.length - visibleCount} remaining)
              </Button>
            ) : null}
          </m.div>

          {isLargeDesktop ? (
            <div className="lg:sticky lg:top-20">
              {activeSelectedId ? (
                <JobDetailView jobId={activeSelectedId} />
              ) : (
                <EmptyState
                  icon={MousePointerClick}
                  title="Select a placement drive"
                  description="Choose any drive from the left list to inspect details and apply."
                />
              )}
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}
