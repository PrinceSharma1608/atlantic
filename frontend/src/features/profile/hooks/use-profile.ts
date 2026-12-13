"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api/client";
import { qk } from "@/lib/api/queryKeys";
import type {
  PlacementCycle,
  ResumeItem,
  StudentAcademics,
  StudentCompleteness,
  StudentProfile,
  SupportCategory,
} from "@/types/domain";

export function useProfileQuery() {
  return useQuery({
    queryKey: qk.profile,
    queryFn: () => apiFetch<StudentProfile>("/students/me/"),
    staleTime: 60_000,
  });
}

export function useAcademicsQuery() {
  return useQuery({
    queryKey: qk.academics,
    queryFn: () => apiFetch<StudentAcademics>("/students/me/academics/"),
    staleTime: 60_000,
  });
}

export function useProfileCompletenessQuery() {
  return useQuery({
    queryKey: qk.completeness,
    queryFn: () => apiFetch<StudentCompleteness>("/students/me/completeness/"),
    staleTime: 60_000,
  });
}

export function useResumesQuery() {
  return useQuery({
    queryKey: qk.resumes,
    queryFn: () => apiFetch<ResumeItem[]>("/students/me/resumes/"),
    staleTime: 60_000,
  });
}

export function useCyclesQuery() {
  return useQuery({
    queryKey: qk.cycles,
    queryFn: () => apiFetch<PlacementCycle[]>("/cycles/"),
    staleTime: 300_000,
  });
}

export function useUpdateProfileMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: Partial<StudentProfile>) =>
      apiFetch<StudentProfile>("/students/me/", {
        method: "PATCH",
        body: payload,
      }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: qk.profile }),
        queryClient.invalidateQueries({ queryKey: qk.completeness }),
        queryClient.invalidateQueries({ queryKey: qk.dashboard }),
        queryClient.invalidateQueries({ queryKey: qk.me }),
      ]);
    },
  });
}

export function useUploadResumeMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (file: File) => {
      const formData = new FormData();
      formData.append("file", file);
      return apiFetch<ResumeItem>("/students/me/resumes/", {
        method: "POST",
        body: formData,
      });
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: qk.resumes }),
        queryClient.invalidateQueries({ queryKey: qk.completeness }),
      ]);
    },
  });
}

export function useSetPrimaryResumeMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) =>
      apiFetch<ResumeItem>(`/students/me/resumes/${id}/`, {
        method: "PATCH",
        body: { isPrimary: true },
      }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: qk.resumes }),
        queryClient.invalidateQueries({ queryKey: qk.completeness }),
      ]);
    },
  });
}

export function useDeleteResumeMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) =>
      apiFetch<void>(`/students/me/resumes/${id}/`, {
        method: "DELETE",
      }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: qk.resumes }),
        queryClient.invalidateQueries({ queryKey: qk.completeness }),
      ]);
    },
  });
}

export function useResumeDownloadMutation() {
  return useMutation({
    mutationFn: (id: number) =>
      apiFetch<{ url: string; expiresIn: number }>(`/students/me/resumes/${id}/download/`),
  });
}

export function useSupportRequestMutation() {
  return useMutation({
    mutationFn: (payload: { category: SupportCategory; subject: string; message: string }) =>
      apiFetch<{ id: number }>("/support/requests/", {
        method: "POST",
        body: payload,
      }),
  });
}
