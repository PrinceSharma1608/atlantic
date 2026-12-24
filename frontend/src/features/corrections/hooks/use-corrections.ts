"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api/client";
import { qk } from "@/lib/api/queryKeys";
import { API_ROUTES } from "@/lib/api/routes";
import type { CorrectionRequestsListResponse } from "@/types/domain";

export interface CreateCorrectionPayload {
  reason: string;
  changes: Record<string, unknown>;
}

export function buildCorrectionPayload(input: {
  reason: string;
  fieldKey: string;
  proposedValue: string;
  semester?: number | null;
}): CreateCorrectionPayload {
  const trimmedReason = input.reason.trim();
  const trimmedVal = input.proposedValue.trim();

  if (input.fieldKey === "sgpa" && input.semester) {
    return {
      reason: trimmedReason,
      changes: {
        semester_results: [{ semester: input.semester, sgpa: Number(trimmedVal) }],
      },
    };
  }
  if (input.fieldKey === "active_backlogs" || input.fieldKey === "total_backlogs") {
    return {
      reason: trimmedReason,
      changes: {
        [input.fieldKey]: Number(trimmedVal),
      },
    };
  }

  return {
    reason: trimmedReason,
    changes: {
      [input.fieldKey]: trimmedVal,
    },
  };
}

export function useStudentCorrectionRequestsQuery(status?: string, offset = 0) {
  return useQuery({
    queryKey: qk.biodata.correctionRequests({ status: status ?? "ALL", offset }),
    queryFn: () =>
      apiFetch<CorrectionRequestsListResponse>(API_ROUTES.biodata.correctionRequests, {
        params: { status, offset },
      }),
    staleTime: 30_000,
  });
}

export function useCreateCorrectionRequestMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateCorrectionPayload) =>
      apiFetch<{ requestId: number; status: string; createdAt: string }>(
        API_ROUTES.biodata.correctionRequests,
        {
          method: "POST",
          body: payload,
        },
      ),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: qk.biodata.correctionRequests({}) }),
        queryClient.invalidateQueries({ queryKey: qk.dash.student }),
      ]);
    },
  });
}
