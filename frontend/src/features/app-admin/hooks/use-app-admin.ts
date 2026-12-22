"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api/client";
import { qk } from "@/lib/api/queryKeys";
import { API_ROUTES } from "@/lib/api/routes";
import type { AdminDashboardResponse, AdminFeedbackInboxResponse } from "@/types/domain";

export function buildSubmitFeedbackPayload(input: {
  type: "ISSUE" | "FEEDBACK";
  title: string;
  message: string;
  pagePath?: string | null;
}) {
  const cleanPath = input.pagePath ? input.pagePath.split("?")[0]?.slice(0, 200) : undefined;
  return {
    type: input.type,
    title: input.title.trim().slice(0, 150),
    message: input.message.trim().slice(0, 5000),
    ...(cleanPath ? { page_path: cleanPath } : {}),
  };
}

export function useAppAdminDashboardQuery(enabled = true) {
  return useQuery({
    queryKey: qk.appAdmin.dashboard,
    queryFn: () => apiFetch<AdminDashboardResponse>(API_ROUTES.admin.dashboard),
    staleTime: 60_000,
    enabled,
  });
}

export function useAppAdminFeedbackInboxQuery(
  filters: {
    type?: string;
    sender_role?: string;
    sender_id?: string;
    search?: string;
    date_from?: string;
    date_to?: string;
    limit?: number;
    offset?: number;
  } = {},
  enabled = true,
) {
  return useQuery({
    queryKey: qk.appAdmin.feedback(filters),
    queryFn: () =>
      apiFetch<AdminFeedbackInboxResponse>(API_ROUTES.admin.feedback, {
        params: filters,
      }),
    staleTime: 30_000,
    enabled,
  });
}

export function useSubmitFeedbackMutation() {
  return useMutation({
    mutationFn: (input: {
      type: "ISSUE" | "FEEDBACK";
      title: string;
      message: string;
      pagePath?: string | null;
    }) =>
      apiFetch<{ feedbackId: number; type: string; createdAt: string }>(
        API_ROUTES.admin.feedback,
        {
          method: "POST",
          body: buildSubmitFeedbackPayload(input),
        },
      ),
  });
}
