"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api/client";
import { qk } from "@/lib/api/queryKeys";
import { capabilities } from "@/lib/config/capabilities";
import type {
  AcademicImportCommitResult,
  AcademicImportDryRun,
  AcademicImportHistoryItem,
  AdminStudentItem,
  Paginated,
} from "@/types/domain";

export interface AdminStudentFilters {
  q?: string;
  profileVerified?: "all" | "verified" | "unverified";
  flagged?: "all" | "flagged";
  page?: number;
  pageSize?: number;
}

export function useAdminStudentsQuery(filters: AdminStudentFilters) {
  return useQuery({
    queryKey: qk.admin.students.list(filters),
    queryFn: () =>
      apiFetch<Paginated<AdminStudentItem>>("/admin/students/", {
        params: {
          q: filters.q || undefined,
          profile_verified:
            filters.profileVerified === "verified"
              ? "true"
              : filters.profileVerified === "unverified"
                ? "false"
                : undefined,
          flagged: filters.flagged === "flagged" ? "true" : undefined,
          page: filters.page ?? 1,
          page_size: filters.pageSize,
        },
      }),
    staleTime: 30_000,
    enabled: capabilities.mockModules,
  });
}

export function useAdminImportsQuery() {
  return useQuery({
    queryKey: qk.admin.imports,
    queryFn: () => apiFetch<AcademicImportHistoryItem[]>("/admin/imports/"),
    staleTime: 30_000,
    enabled: capabilities.mockModules,
  });
}

export function useUploadAcademicsMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (params: { file: File; dryRun: boolean }) => {
      const formData = new FormData();
      formData.append("file", params.file);
      return apiFetch<AcademicImportDryRun | AcademicImportCommitResult>(
        "/admin/imports/academics/",
        {
          method: "POST",
          params: { dry_run: params.dryRun ? "true" : "false" },
          body: formData,
        },
      );
    },
    onSuccess: (_data, variables) => {
      if (!variables.dryRun) {
        void queryClient.invalidateQueries({ queryKey: qk.admin.imports });
        void queryClient.invalidateQueries({ queryKey: qk.admin.students.all });
      }
    },
  });
}

export function useFlagStudentMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (params: { regNo: string; isFlagged: boolean; comment: string }) =>
      apiFetch<AdminStudentItem>(`/admin/students/${encodeURIComponent(params.regNo)}/flag/`, {
        method: "PATCH",
        body: {
          isFlagged: params.isFlagged,
          comment: params.comment,
        },
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: qk.admin.students.all });
    },
  });
}
