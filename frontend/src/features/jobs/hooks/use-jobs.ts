"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api/client";
import { qk } from "@/lib/api/queryKeys";
import { API_ROUTES } from "@/lib/api/routes";
import { capabilities } from "@/lib/config/capabilities";
import type {
  ApplyJobGetResponse,
  ApplyJobPostResponse,
  PlacementJobListResponse,
} from "@/types/domain";

export function usePlacementJobsQuery() {
  return useQuery({
    queryKey: qk.placements.jobs,
    queryFn: ({ signal }) => apiFetch<PlacementJobListResponse>(API_ROUTES.placements.jobs, { signal }),
    staleTime: 45_000,
    enabled: capabilities.placementJobs,
  });
}

export function useApplyJobQuery(jobId: number | null) {
  return useQuery({
    queryKey: qk.placements.apply(jobId ?? 0),
    queryFn: ({ signal }) => apiFetch<ApplyJobGetResponse>(API_ROUTES.placements.apply(jobId ?? 0), { signal }),
    enabled: Boolean(jobId) && capabilities.placementApply,
    staleTime: 45_000,
  });
}

export function useSubmitApplicationMutation(jobId: number) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (answers: Record<string, unknown>) =>
      apiFetch<ApplyJobPostResponse>(API_ROUTES.placements.apply(jobId), {
        method: "POST",
        body: { answers },
      }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: qk.placements.apply(jobId) }),
        queryClient.invalidateQueries({ queryKey: qk.placements.jobs }),
        queryClient.invalidateQueries({ queryKey: qk.dash.student }),
        queryClient.invalidateQueries({ queryKey: qk.dashboard }),
      ]);
    },
  });
}
