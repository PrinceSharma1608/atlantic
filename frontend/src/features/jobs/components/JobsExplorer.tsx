"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Briefcase, MousePointerClick } from "lucide-react";
import { motion } from "framer-motion";
import { FilterBar } from "@/components/data/FilterBar";
import { Pagination } from "@/components/data/Pagination";
import { JobCard } from "@/components/domain/JobCard";
import { ComingSoonState } from "@/components/feedback/ComingSoonState";
import { EmptyState } from "@/components/feedback/EmptyState";
import { capabilities } from "@/lib/config/capabilities";
import { ErrorState } from "@/components/feedback/ErrorState";
import { CardListSkeleton } from "@/components/feedback/Skeletons";
import { PageHeader } from "@/components/layout/PageHeader";
import { staggerContainer } from "@/components/motion/variants";
import { Button } from "@/components/ui/button";
import { useJobsQuery } from "@/features/jobs/hooks/use-jobs";
import { useDebounce } from "@/hooks/use-debounce";
import { useMediaQuery } from "@/hooks/use-media-query";
import { isApiError } from "@/lib/api/errors";
import { PAGE_SIZE } from "@/lib/config/constants";
import type { JobStatus, JobType } from "@/types/domain";
import { JobDetailView } from "./JobDetailView";

/**
 * Jobs directory with URL-synced filters:
 * - >= lg: two-pane master-detail (left list + right sticky detail)
 * - < lg: filter sheet + list cards routing to `/jobs/[id]`
 */
export function JobsExplorer() {
  if (!capabilities.mockModules) {
    return (
      <div className="space-y-6">
        <PageHeader title="Placement drives" description="Explore eligible roles and deadlines" />
        <ComingSoonState
          title="Placement drives are coming soon"
          description="Live campus drives and applications will open here once backend tables are ready."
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
  const urlStatus = (searchParams.get("status") ?? "") as JobStatus | "";
  const urlEligible = searchParams.get("eligible") === "true";
  const urlJobType = (searchParams.get("job_type") ?? "") as JobType | "";
  const urlOrdering = (searchParams.get("ordering") ?? "deadline") as "deadline" | "-created";
  const urlPage = Math.max(1, Number.parseInt(searchParams.get("page") ?? "1", 10) || 1);
  const urlSelected = Number.parseInt(searchParams.get("selected") ?? "0", 10) || null;

  const [searchInput, setSearchInput] = useState(urlQ);
  const debouncedSearch = useDebounce(searchInput, 300);

  const updateUrlParams = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(searchParams.toString());
    for (const [key, val] of Object.entries(patch)) {
      if (val === null || val === "") {
        next.delete(key);
      } else {
        next.set(key, val);
      }
    }
    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };

  useEffect(() => {
    if (debouncedSearch !== urlQ) {
      updateUrlParams({ q: debouncedSearch || null, page: null });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedSearch]);

  const jobsQuery = useJobsQuery({
    q: urlQ,
    status: urlStatus,
    eligible: urlEligible,
    jobType: urlJobType,
    ordering: urlOrdering,
    page: urlPage,
  });

  const activeFilterCount =
    (urlStatus ? 1 : 0) + (urlEligible ? 1 : 0) + (urlJobType ? 1 : 0);

  const clearAllFilters = () => {
    setSearchInput("");
    router.replace(pathname, { scroll: false });
  };

  const results = jobsQuery.data?.results ?? [];
  const totalCount = jobsQuery.data?.count ?? 0;
  const activeJobId =
    urlSelected && results.some((j) => j.id === urlSelected)
      ? urlSelected
      : (results[0]?.id ?? null);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Placement Drives"
        description={
          jobsQuery.data
            ? `${totalCount} ${totalCount === 1 ? "drive" : "drives"} matching your filters.`
            : "Browse open, upcoming, and past placement drives."
        }
      />

      <FilterBar
        searchValue={searchInput}
        onSearchChange={setSearchInput}
        searchPlaceholder="Search role, company, or location..."
        activeFilterCount={activeFilterCount}
        onClearFilters={clearAllFilters}
      >
        <div className="flex flex-col gap-3 md:flex-row md:items-center">
          <select
            aria-label="Filter by drive status"
            value={urlStatus}
            onChange={(e) => updateUrlParams({ status: e.target.value || null, page: null })}
            className="min-h-11 rounded-sm border border-border bg-surface px-3 text-sm text-foreground md:min-h-10"
          >
            <option value="">All statuses</option>
            <option value="open">Open</option>
            <option value="upcoming">Upcoming</option>
            <option value="closed">Closed</option>
          </select>

          <select
            aria-label="Filter by job type"
            value={urlJobType}
            onChange={(e) => updateUrlParams({ job_type: e.target.value || null, page: null })}
            className="min-h-11 rounded-sm border border-border bg-surface px-3 text-sm text-foreground md:min-h-10"
          >
            <option value="">All types</option>
            <option value="full_time">Full-time</option>
            <option value="internship">Internship</option>
            <option value="internship_ppo">Intern + PPO</option>
          </select>

          <Button
            type="button"
            size="sm"
            variant={urlEligible ? "primary" : "secondary"}
            aria-pressed={urlEligible}
            onClick={() =>
              updateUrlParams({ eligible: urlEligible ? null : "true", page: null })
            }
            className="min-h-11 md:min-h-10"
          >
            Eligible only
          </Button>

          <select
            aria-label="Sort drives"
            value={urlOrdering}
            onChange={(e) => updateUrlParams({ ordering: e.target.value, page: null })}
            className="min-h-11 rounded-sm border border-border bg-surface px-3 text-sm text-foreground md:min-h-10"
          >
            <option value="deadline">Soonest deadline</option>
            <option value="-created">Newest first</option>
          </select>
        </div>
      </FilterBar>

      {jobsQuery.isPending ? (
        <CardListSkeleton rows={4} />
      ) : jobsQuery.isError ? (
        <ErrorState
          message={
            isApiError(jobsQuery.error) ? jobsQuery.error.message : "Could not load placement drives."
          }
          requestId={isApiError(jobsQuery.error) ? jobsQuery.error.requestId : undefined}
          onRetry={() => void jobsQuery.refetch()}
        />
      ) : results.length === 0 ? (
        <EmptyState
          icon={Briefcase}
          title="No matching placement drives"
          description="Try adjusting your search or clearing filters to view all available drives."
          action={{ label: "Clear filters", onClick: clearAllFilters }}
        />
      ) : isLargeDesktop ? (
        <div className="grid items-start gap-6 lg:grid-cols-[420px_1fr]">
          <div className="space-y-3">
            <motion.div
              variants={staggerContainer}
              initial="hidden"
              animate="show"
              className="space-y-3"
            >
              {results.map((job) => (
                <JobCard
                  key={job.id}
                  job={job}
                  selected={activeJobId === job.id}
                  onSelect={(selectedJob) =>
                    updateUrlParams({ selected: String(selectedJob.id) })
                  }
                />
              ))}
            </motion.div>
            <Pagination
              page={urlPage}
              totalCount={totalCount}
              pageSize={PAGE_SIZE}
              onPageChange={(nextPage) => updateUrlParams({ page: String(nextPage) })}
            />
          </div>

          <div className="sticky top-22">
            {activeJobId ? (
              <JobDetailView jobId={activeJobId} />
            ) : (
              <EmptyState
                icon={MousePointerClick}
                title="Select a job to view details"
                description="Choose any placement drive from the list on the left."
              />
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <motion.div
            variants={staggerContainer}
            initial="hidden"
            animate="show"
            className="space-y-3"
          >
            {results.map((job) => (
              <JobCard key={job.id} job={job} href={`/jobs/${job.id}`} />
            ))}
          </motion.div>
          <Pagination
            page={urlPage}
            totalCount={totalCount}
            pageSize={PAGE_SIZE}
            onPageChange={(nextPage) => updateUrlParams({ page: String(nextPage) })}
          />
        </div>
      )}
    </div>
  );
}
