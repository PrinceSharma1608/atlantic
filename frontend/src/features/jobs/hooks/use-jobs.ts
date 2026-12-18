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
    queryFn: () => apiFetch<PlacementJobListResponse>(API_ROUTES.placements.jobs),
    staleTime: 30_000,
    enabled: capabilities.placementJobs,
  });
}

export function useApplyJobQuery(jobId: number | null) {
  return useQuery({
    queryKey: qk.placements.apply(jobId ?? 0),
    queryFn: () => apiFetch<ApplyJobGetResponse>(API_ROUTES.placements.apply(jobId ?? 0)),
    enabled: Boolean(jobId) && capabilities.placementApply,
    staleTime: 15_000,
    retry: (failureCount, error) => {
      // Do not retry 403 ineligible or 404 responses
      if (
        typeof error === "object" &&
        error !== null &&
        "status" in error &&
        ((error as { status: number }).status === 403 ||
          (error as { status: number }).status === 404)
      ) {
        return false;
      }
      return failureCount < 2;
    },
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
        queryClient.invalidateQueries({ queryKey: qk.dashboard }),
      ]);
    },
  });
}
