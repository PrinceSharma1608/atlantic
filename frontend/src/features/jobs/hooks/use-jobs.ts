"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api/client";
import { qk } from "@/lib/api/queryKeys";
import { capabilities } from "@/lib/config/capabilities";
import type { Application, JobDetail, JobStatus, JobSummary, JobType, Paginated } from "@/types/domain";

export interface JobFilters {
  q?: string;
  status?: JobStatus | "";
  eligible?: boolean;
  jobType?: JobType | "";
  ordering?: "deadline" | "-created";
  page?: number;
}

export function useJobsQuery(filters: JobFilters) {
  return useQuery({
    queryKey: qk.jobs.list(filters),
    queryFn: () =>
      apiFetch<Paginated<JobSummary>>("/jobs/", {
        params: {
          q: filters.q,
          status: filters.status,
          eligible: filters.eligible ? "true" : undefined,
          job_type: filters.jobType,
          ordering: filters.ordering,
          page: filters.page ?? 1,
        },
      }),
    staleTime: 30_000,
    enabled: capabilities.mockModules,
  });
}

export function useJobDetailQuery(jobId: number | null) {
  return useQuery({
    queryKey: qk.jobs.detail(jobId ?? 0),
    queryFn: () => apiFetch<JobDetail>(`/jobs/${jobId}/`),
    enabled: Boolean(jobId) && capabilities.mockModules,
    staleTime: 30_000,
  });
}

export interface ApplyJobPayload {
  resumeId: number;
  answers: Array<{ questionId: number; value: string }>;
  idempotencyKey: string;
}

export function useApplyJobMutation(jobId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ resumeId, answers, idempotencyKey }: ApplyJobPayload) =>
      apiFetch<Application>(`/jobs/${jobId}/apply/`, {
        method: "POST",
        idempotencyKey,
        body: { resumeId, answers },
      }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: qk.jobs.all }),
        queryClient.invalidateQueries({ queryKey: qk.jobs.detail(jobId) }),
        queryClient.invalidateQueries({ queryKey: qk.applications.all }),
        queryClient.invalidateQueries({ queryKey: qk.dashboard }),
      ]);
    },
  });
}
