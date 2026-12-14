"use client";

import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api/client";
import { qk } from "@/lib/api/queryKeys";
import { capabilities } from "@/lib/config/capabilities";
import type { Application, Paginated, StudentDashboard } from "@/types/domain";

export function useDashboardQuery() {
  return useQuery({
    queryKey: qk.dashboard,
    queryFn: () => apiFetch<StudentDashboard>("/students/me/dashboard/"),
    staleTime: 30_000,
    enabled: capabilities.mockModules,
  });
}

export function useRecentApplicationsQuery() {
  return useQuery({
    queryKey: qk.applications.list({ page: 1 }),
    queryFn: () => apiFetch<Paginated<Application>>("/applications/", { params: { page: 1 } }),
    staleTime: 30_000,
    enabled: capabilities.mockModules,
  });
}
