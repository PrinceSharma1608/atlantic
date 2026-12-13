"use client";

import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api/client";
import { qk } from "@/lib/api/queryKeys";
import type {
  Application,
  Paginated,
  StudentCompleteness,
  StudentDashboard,
} from "@/types/domain";

export function useDashboardQuery() {
  return useQuery({
    queryKey: qk.dashboard,
    queryFn: () => apiFetch<StudentDashboard>("/students/me/dashboard/"),
    staleTime: 30_000,
  });
}

export function useCompletenessQuery() {
  return useQuery({
    queryKey: qk.completeness,
    queryFn: () => apiFetch<StudentCompleteness>("/students/me/completeness/"),
    staleTime: 60_000,
  });
}

export function useRecentApplicationsQuery() {
  return useQuery({
    queryKey: qk.applications.list({ page: 1 }),
    queryFn: () => apiFetch<Paginated<Application>>("/applications/", { params: { page: 1 } }),
    staleTime: 30_000,
  });
}
