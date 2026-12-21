"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api/client";
import { qk } from "@/lib/api/queryKeys";
import { API_ROUTES } from "@/lib/api/routes";
import { capabilities } from "@/lib/config/capabilities";
import type {
  Application,
  ApplicationUpdatesResponse,
  MyApplicationDetail,
  MyApplicationsListResponse,
  MyPlacementsResponse,
  Paginated,
} from "@/types/domain";

export function buildApplicationEditPayload(answers: Record<string, unknown>) {
  return {
    action: "EDIT" as const,
    answers,
  };
}

export function buildApplicationWithdrawPayload() {
  return {
    action: "WITHDRAW" as const,
  };
}

export function buildApplicationDeclineOfferPayload() {
  return {
    action: "DECLINE_OFFER" as const,
  };
}

export function buildApplicationUpdatePayload(
  updateId: string,
  answers: Record<string, unknown>,
) {
  return {
    update_id: updateId,
    answers,
  };
}

export function useMyApplicationsQuery(enabled = true) {
  return useQuery({
    queryKey: qk.placements.applications,
    queryFn: () => apiFetch<MyApplicationsListResponse>(API_ROUTES.placement.applications),
    staleTime: 30_000,
    enabled,
  });
}

export function useMyApplicationDetailQuery(jobId: number, enabled = true) {
  return useQuery({
    queryKey: qk.placements.applicationDetail(jobId),
    queryFn: () =>
      apiFetch<MyApplicationDetail>(API_ROUTES.placement.applicationDetail(jobId), {
        raw: false,
      }),
    staleTime: 30_000,
    enabled: enabled && Number.isFinite(jobId) && jobId > 0,
  });
}

export function usePatchMyApplicationMutation(jobId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (
      payload:
        | { action: "EDIT"; answers: Record<string, unknown> }
        | { action: "WITHDRAW" }
        | { action: "DECLINE_OFFER" },
    ) =>
      apiFetch<{ message: string; applicationId: number; status?: string }>(
        API_ROUTES.placement.applicationDetail(jobId),
        {
          method: "PATCH",
          body: payload,
        },
      ),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: qk.placements.applications }),
        queryClient.invalidateQueries({ queryKey: qk.placements.applicationDetail(jobId) }),
        queryClient.invalidateQueries({ queryKey: qk.placements.apply(jobId) }),
        queryClient.invalidateQueries({ queryKey: qk.dash.student }),
      ]);
    },
  });
}

export function useApplicationUpdatesQuery(jobId: number, enabled = true) {
  return useQuery({
    queryKey: qk.placements.applicationUpdates(jobId),
    queryFn: () =>
      apiFetch<ApplicationUpdatesResponse>(API_ROUTES.placement.applicationUpdates(jobId)),
    staleTime: 30_000,
    enabled: enabled && Number.isFinite(jobId) && jobId > 0,
  });
}

export function useSubmitApplicationUpdateMutation(jobId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { updateId: string; answers: Record<string, unknown> }) =>
      apiFetch<{
        message: string;
        applicationId: number;
        updateId: string;
        completedUpdates: string[];
        pendingUpdatesCount: number;
      }>(API_ROUTES.placement.applicationUpdates(jobId), {
        method: "POST",
        body: buildApplicationUpdatePayload(input.updateId, input.answers),
      }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: qk.placements.applicationUpdates(jobId) }),
        queryClient.invalidateQueries({ queryKey: qk.placements.applicationDetail(jobId) }),
        queryClient.invalidateQueries({ queryKey: qk.placements.applications }),
        queryClient.invalidateQueries({ queryKey: qk.dash.student }),
      ]);
    },
  });
}

export function useMyPlacementsQuery(enabled = true) {
  return useQuery({
    queryKey: qk.placements.myPlacements,
    queryFn: () => apiFetch<MyPlacementsResponse>(API_ROUTES.placement.myPlacements),
    staleTime: 60_000,
    enabled,
  });
}

// Legacy mock-only hooks retained for mockModules compatibility
export function useApplicationsQuery(page = 1) {
  return useQuery({
    queryKey: qk.applications.list({ page }),
    queryFn: () => apiFetch<Paginated<Application>>("/applications/", { params: { page } }),
    staleTime: 30_000,
    enabled: capabilities.mockModules,
  });
}

export function useWithdrawApplicationMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (applicationId: number) =>
      apiFetch<Application>(`/applications/${applicationId}/withdraw/`, {
        method: "POST",
      }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: qk.applications.all }),
        queryClient.invalidateQueries({ queryKey: qk.placements.all }),
        queryClient.invalidateQueries({ queryKey: qk.dashboard }),
      ]);
    },
  });
}
