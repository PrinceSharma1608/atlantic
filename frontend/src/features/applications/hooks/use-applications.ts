"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api/client";
import { qk } from "@/lib/api/queryKeys";
import type { Application, Paginated } from "@/types/domain";

export function useApplicationsQuery(page = 1) {
  return useQuery({
    queryKey: qk.applications.list({ page }),
    queryFn: () => apiFetch<Paginated<Application>>("/applications/", { params: { page } }),
    staleTime: 30_000,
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
        queryClient.invalidateQueries({ queryKey: qk.jobs.all }),
        queryClient.invalidateQueries({ queryKey: qk.dashboard }),
      ]);
    },
  });
}
