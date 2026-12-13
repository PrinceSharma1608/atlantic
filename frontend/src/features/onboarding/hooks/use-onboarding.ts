"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api/client";
import { qk } from "@/lib/api/queryKeys";
import type { ResumeItem, StudentProfile } from "@/types/domain";

export function useOnboardingProfile() {
  return useQuery({
    queryKey: qk.profile,
    queryFn: () => apiFetch<StudentProfile>("/students/me/"),
    staleTime: 60_000,
  });
}

export interface SaveOnboardingPayload {
  fullName?: string;
  gender?: string;
  phone?: string;
  whatsappNumber?: string;
  dateOfBirth?: string;
  personalEmail?: string;
  linkedinUrl?: string;
  githubUrl?: string;
  portfolioUrl?: string;
  onboardingStep?: number;
  onboardingComplete?: boolean;
}

export function useSaveOnboardingMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: SaveOnboardingPayload) =>
      apiFetch<StudentProfile>("/students/me/", {
        method: "PATCH",
        body: payload,
      }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: qk.me }),
        queryClient.invalidateQueries({ queryKey: qk.profile }),
        queryClient.invalidateQueries({ queryKey: qk.completeness }),
      ]);
    },
  });
}

export function useUploadOnboardingResumeMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ file, setAsPrimary }: { file: File; setAsPrimary: boolean }) => {
      const formData = new FormData();
      formData.append("file", file);
      const created = await apiFetch<ResumeItem>("/students/me/resumes/", {
        method: "POST",
        body: formData,
      });
      if (setAsPrimary && !created.isPrimary) {
        return apiFetch<ResumeItem>(`/students/me/resumes/${created.id}/`, {
          method: "PATCH",
          body: { isPrimary: true },
        });
      }
      return created;
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: qk.resumes }),
        queryClient.invalidateQueries({ queryKey: qk.completeness }),
      ]);
    },
  });
}
