"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api/client";
import { qk } from "@/lib/api/queryKeys";
import { API_ROUTES } from "@/lib/api/routes";
import { capabilities } from "@/lib/config/capabilities";
import type {
  TpoApplicantsResponse,
  TpoBulkApplicantActionPayload,
  TpoBulkApplicantActionResponse,
  TpoCreateJobPayload,
  TpoCreateJobResponse,
  TpoJobListResponse,
  TpoManageJobPayload,
  TpoManageJobResponse,
} from "@/types/domain";

export interface TpoApplicantFilters {
  regNo?: string;
  roundId?: number | null;
  status?: string;
}

export function useTpoJobsQuery() {
  return useQuery({
    queryKey: qk.tpo.jobs,
    queryFn: () => apiFetch<TpoJobListResponse>(API_ROUTES.tpo.jobs),
    staleTime: 20_000,
    enabled: capabilities.tpoJobs,
  });
}

export function useCreateTpoJobMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: TpoCreateJobPayload) =>
      apiFetch<TpoCreateJobResponse>(API_ROUTES.tpo.createJob, {
        method: "POST",
        body: payload,
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: qk.tpo.jobs });
    },
  });
}

export function useManageTpoJobMutation(jobId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: TpoManageJobPayload) =>
      apiFetch<TpoManageJobResponse>(API_ROUTES.tpo.manageJob(jobId), {
        method: "PATCH",
        body: payload,
      }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: qk.tpo.jobs }),
        queryClient.invalidateQueries({ queryKey: qk.placements.jobs }),
      ]);
    },
  });
}

export function useDeleteTpoDraftMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (jobId: number) =>
      apiFetch<{ message: string }>(API_ROUTES.tpo.manageJob(jobId), {
        method: "DELETE",
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: qk.tpo.jobs });
    },
  });
}

export function useTpoApplicantsQuery(jobId: number | null, filters: TpoApplicantFilters) {
  return useQuery({
    queryKey: qk.tpo.applicants(jobId ?? 0, filters),
    queryFn: async () => {
      // Use `raw: true` so dynamic `row[column.key]` matches `column.key` verbatim (`reg_no`, `answer_*`).
      const raw = await apiFetch<{
        job_id: number;
        company_name: string;
        job_title: string;
        total_applications: number;
        columns: TpoApplicantsResponse["columns"];
        rows: TpoApplicantsResponse["rows"];
      }>(API_ROUTES.tpo.applicants(jobId ?? 0), {
        raw: true,
        params: {
          reg_no: filters.regNo || undefined,
          round_id: filters.roundId ?? undefined,
          status: filters.status || undefined,
        },
      });
      return {
        jobId: raw.job_id,
        companyName: raw.company_name,
        jobTitle: raw.job_title,
        totalApplications: raw.total_applications,
        columns: raw.columns,
        rows: raw.rows,
      } satisfies TpoApplicantsResponse;
    },
    enabled: Boolean(jobId) && capabilities.tpoApplicants,
    staleTime: 15_000,
  });
}

export function useBulkApplicantActionMutation(jobId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: TpoBulkApplicantActionPayload) =>
      apiFetch<TpoBulkApplicantActionResponse>(API_ROUTES.tpo.applicants(jobId), {
        method: "PATCH",
        body: payload,
      }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: qk.tpo.all }),
        queryClient.invalidateQueries({ queryKey: qk.tpo.jobs }),
      ]);
    },
  });
}
