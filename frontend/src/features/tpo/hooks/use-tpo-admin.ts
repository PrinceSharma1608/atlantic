"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api/client";
import { qk } from "@/lib/api/queryKeys";
import { API_ROUTES } from "@/lib/api/routes";
import type {
  ApplicationFieldConfig,
  CorrectionRequestsListResponse,
  ExcelImportPreviewResponse,
  RegistrationBatchItem,
  SemesterSettingsResponse,
  TpoAnnouncementResponse,
  TpoApplicantRow,
  TpoDashboardV2,
  TpoFormOptionsResponse,
  TpoJobOptionsResponse,
  TpoJobPlacementsResponse,
  TpoManageJobDetail,
  TpoPlacementOptionsResponse,
  TpoProgramOptionsResponse,
  TpoReportFilters,
  TpoReportOptionsResponse,
  TpoReportResponse,
  TpoSemesterOptionsResponse,
  TpoStudentOptionsResponse,
  TpoStudentProfileResponse,
} from "@/types/domain";

/** Guard: a job cannot transition to COMPLETED while applications remain unresolved. */
export function canCompleteJob(rows: TpoApplicantRow[] | undefined): boolean {
  if (!rows) return true;
  return !rows.some((row) => ["SELECTED", "APPLIED", "SHORTLISTED"].includes(String(row.status)));
}

export function buildOfferDeclinedPayload(regNos: string[]) {
  return {
    reg_nos: regNos,
    status: "OFFER_DECLINED" as const,
  };
}

export function buildConfirmPlacementsPayload(
  placements: Array<{
    regNo: string;
    ctc?: number | null;
    stipend?: number | null;
    placementDetails?: Record<string, unknown>;
  }>,
) {
  return {
    placements: placements.map((p) => ({
      reg_no: p.regNo,
      ...(p.ctc !== undefined && p.ctc !== null ? { ctc: p.ctc } : {}),
      ...(p.stipend !== undefined && p.stipend !== null ? { stipend: p.stipend } : {}),
      ...(p.placementDetails ? { placement_details: p.placementDetails } : {}),
    })),
  };
}

export function buildTpoProfilePatchPayload(input: {
  requestId?: number;
  status?: "RESOLVED" | "REJECTED";
  changes?: Record<string, unknown>;
  cgpaVerified?: boolean;
  remark?: string;
}) {
  if (input.status === "REJECTED") {
    return {
      ...(input.requestId ? { request_id: input.requestId } : {}),
      status: "REJECTED" as const,
      remark: input.remark?.trim() ?? "",
    };
  }
  return {
    ...(input.requestId ? { request_id: input.requestId } : {}),
    ...(input.status ? { status: input.status } : {}),
    ...(input.changes && Object.keys(input.changes).length > 0 ? { changes: input.changes } : {}),
    ...(input.cgpaVerified !== undefined ? { cgpa_verified: input.cgpaVerified } : {}),
    ...(input.remark?.trim() ? { remark: input.remark.trim() } : {}),
  };
}

export function buildTpoReportPayload(input: {
  reportType?: "student" | "company";
  filters?: TpoReportFilters;
  groupBy?: string | null;
  columns?: string[];
}) {
  return {
    ...(input.reportType ? { report_type: input.reportType } : {}),
    ...(input.filters ? { filters: input.filters } : {}),
    ...(input.groupBy ? { group_by: input.groupBy } : {}),
    ...(input.columns && input.columns.length > 0 ? { columns: input.columns } : {}),
  };
}

export function buildTpoAnnouncementPayload(input: {
  title: string;
  message: string;
  recipients: Record<string, unknown>;
}) {
  return {
    title: input.title.trim(),
    message: input.message.trim(),
    recipients: input.recipients,
  };
}

export function useTpoDashboardV2Query(
  filters: {
    batch?: string;
    degree_id?: string;
    program_id?: string;
    from_date?: string;
    to_date?: string;
  } = {},
) {
  return useQuery({
    queryKey: qk.dash.tpo(filters),
    queryFn: ({ signal }) =>
      apiFetch<TpoDashboardV2>(API_ROUTES.dash.tpo, {
        params: filters,
        signal,
      }),
    placeholderData: keepPreviousData,
    staleTime: 60_000,
  });
}

export function useTpoManageJobDetailQuery(jobId: number, enabled = true) {
  return useQuery({
    queryKey: qk.tpo.manageJob(jobId),
    queryFn: () => apiFetch<TpoManageJobDetail>(API_ROUTES.tpo.manageJob(jobId)),
    staleTime: 30_000,
    enabled: enabled && Number.isFinite(jobId) && jobId > 0,
  });
}

export function useTpoRequestJobUpdateMutation(jobId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (fields: ApplicationFieldConfig[]) =>
      apiFetch<{ updateId: string; createdAt: string; fields: ApplicationFieldConfig[] }>(
        API_ROUTES.tpo.jobUpdates(jobId),
        {
          method: "POST",
          body: { fields },
        },
      ),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: qk.tpo.all });
    },
  });
}

export function useTpoJobPlacementsQuery(jobId: number, enabled = true) {
  return useQuery({
    queryKey: qk.tpo.jobPlacements(jobId),
    queryFn: () => apiFetch<TpoJobPlacementsResponse>(API_ROUTES.tpo.jobPlacements(jobId)),
    staleTime: 30_000,
    enabled: enabled && Number.isFinite(jobId) && jobId > 0,
  });
}

export function useTpoConfirmPlacementsMutation(jobId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (
      placements: Array<{
        regNo: string;
        ctc?: number | null;
        stipend?: number | null;
        placementDetails?: Record<string, unknown>;
      }>,
    ) =>
      apiFetch<{ jobId: number; confirmedCount: number; confirmedStudents: string[] }>(
        API_ROUTES.tpo.jobPlacements(jobId),
        {
          method: "POST",
          body: buildConfirmPlacementsPayload(placements),
        },
      ),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: qk.tpo.jobPlacements(jobId) }),
        queryClient.invalidateQueries({ queryKey: qk.tpo.all }),
        queryClient.invalidateQueries({ queryKey: qk.dash.tpo({}) }),
      ]);
    },
  });
}

export function useTpoOfferDeclinedMutation(jobId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (regNos: string[]) =>
      apiFetch<{ jobId: number; updatedCount: number; updatedStudents: string[] }>(
        API_ROUTES.tpo.jobApplicants(jobId),
        {
          method: "PATCH",
          body: buildOfferDeclinedPayload(regNos),
        },
      ),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: qk.tpo.all }),
        queryClient.invalidateQueries({ queryKey: qk.tpo.jobPlacements(jobId) }),
      ]);
    },
  });
}

export function useTpoCorrectionRequestsQuery(
  filters: {
    status?: string;
    reg_no?: string;
    request_id?: number;
    offset?: number;
  } = {},
) {
  return useQuery({
    queryKey: qk.tpo.correctionRequests(filters),
    queryFn: ({ signal }) =>
      apiFetch<CorrectionRequestsListResponse>(API_ROUTES.tpo.correctionRequests, {
        params: filters,
        signal,
      }),
    placeholderData: keepPreviousData,
    staleTime: 30_000,
  });
}

export function useTpoStudentProfileQuery(regNo: string, enabled = true) {
  return useQuery({
    queryKey: qk.tpo.studentProfile(regNo),
    queryFn: () => apiFetch<TpoStudentProfileResponse>(API_ROUTES.tpo.studentProfile(regNo)),
    staleTime: 30_000,
    enabled: enabled && Boolean(regNo),
  });
}

export function useTpoUpdateStudentProfileMutation(regNo: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      requestId?: number;
      status?: "RESOLVED" | "REJECTED";
      changes?: Record<string, unknown>;
      cgpaVerified?: boolean;
      remark?: string;
    }) =>
      apiFetch<{ message: string; regNo: string; status: string }>(
        API_ROUTES.tpo.studentProfile(regNo),
        {
          method: "PATCH",
          body: buildTpoProfilePatchPayload(input),
        },
      ),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: qk.tpo.studentProfile(regNo) }),
        queryClient.invalidateQueries({ queryKey: qk.tpo.correctionRequests({}) }),
      ]);
    },
  });
}

export function useTpoGenerateReportMutation() {
  return useMutation({
    mutationFn: async (input: {
      reportType?: "student" | "company";
      filters?: TpoReportFilters;
      groupBy?: string | null;
      columns?: string[];
    }): Promise<TpoReportResponse> => {
      const rawRes = await apiFetch<{
        overall_summary?: Record<string, unknown>;
        filtered_summary?: Record<string, unknown>;
        generated_at: string;
        filters: Record<string, unknown>;
        group_by: string | null;
        summary: Record<string, unknown>;
        grouped_statistics: Array<Record<string, unknown>>;
        total_rows: number;
        rows: Array<Record<string, unknown>>;
      }>(API_ROUTES.tpo.reports, {
        method: "POST",
        body: buildTpoReportPayload(input),
        raw: true,
      });
      return {
        overallSummary: rawRes.overall_summary,
        filteredSummary: rawRes.filtered_summary,
        generatedAt: rawRes.generated_at,
        filters: rawRes.filters ?? {},
        groupBy: rawRes.group_by ?? null,
        summary: rawRes.summary ?? {},
        groupedStatistics: rawRes.grouped_statistics ?? [],
        totalRows: rawRes.total_rows ?? 0,
        rows: rawRes.rows ?? [],
      };
    },
  });
}

export function useTpoCreateAnnouncementMutation() {
  return useMutation({
    mutationFn: (input: { title: string; message: string; recipients: Record<string, unknown> }) =>
      apiFetch<TpoAnnouncementResponse>(API_ROUTES.tpo.announcements, {
        method: "POST",
        body: buildTpoAnnouncementPayload(input),
      }),
  });
}

export function useTpoRegistrationBatchesQuery(enabled = true) {
  return useQuery({
    queryKey: qk.tpo.registrationBatches,
    queryFn: () =>
      apiFetch<{ batches: RegistrationBatchItem[] } | RegistrationBatchItem[]>(
        API_ROUTES.tpo.registrationBatches,
      ),
    staleTime: 30_000,
    enabled,
  });
}

export function useTpoToggleRegistrationBatchMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { batchYear: number; enabled: boolean }) =>
      apiFetch<{ message: string; batchYear: number; enabled: boolean }>(
        API_ROUTES.tpo.registrationBatches,
        {
          method: "POST",
          body: { batch_year: input.batchYear, enabled: input.enabled },
        },
      ),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: qk.tpo.all });
    },
  });
}

export function useTpoSemestersQuery(
  filters: { batch_year?: number; program_id?: number } = {},
  enabled = true,
) {
  return useQuery({
    queryKey: qk.tpo.semesters(filters),
    queryFn: () =>
      apiFetch<SemesterSettingsResponse | SemesterSettingsResponse["settings"]>(
        API_ROUTES.tpo.semesters,
        { params: filters },
      ).then((data) => (Array.isArray(data) ? { settings: data } : data)),
    staleTime: 30_000,
    enabled,
  });
}

export function useTpoSaveSemesterSettingMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      batchYear: number;
      programId: number;
      semester: number;
      credits?: number;
      enabled: boolean;
    }) =>
      apiFetch<{ message: string; academicsUpdated?: number }>(API_ROUTES.tpo.semesters, {
        method: "POST",
        body: {
          batch_year: input.batchYear,
          program_id: input.programId,
          semester: input.semester,
          ...(input.credits !== undefined ? { credits: input.credits } : {}),
          enabled: input.enabled,
        },
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: qk.tpo.all });
    },
  });
}

export function useTpoUpdateMaxSemestersMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { programId: number; maxSemesters: number }) =>
      apiFetch<{ message: string }>(API_ROUTES.tpo.semesters, {
        method: "PATCH",
        body: { program_id: input.programId, max_semesters: input.maxSemesters },
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: qk.tpo.all });
    },
  });
}

export function useTpoJobExcelImportMutation(jobId: number, kind: "applicants" | "placements") {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      file: File;
      mode: "preview" | "confirm";
      previewToken?: string;
      rejectRemaining?: boolean;
    }) => {
      const formData = new FormData();
      formData.append("file", input.file);
      formData.append("mode", input.mode);
      if (input.previewToken) formData.append("preview_token", input.previewToken);
      if (input.rejectRemaining) formData.append("reject_remaining", "true");

      const route =
        kind === "applicants"
          ? API_ROUTES.tpo.applicantsImport(jobId)
          : API_ROUTES.tpo.placementsImport(jobId);

      return apiFetch<ExcelImportPreviewResponse>(route, {
        method: "POST",
        body: formData,
      });
    },
    onSuccess: async (res) => {
      if (res.mode === "confirm") {
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: qk.tpo.all }),
          queryClient.invalidateQueries({ queryKey: qk.tpo.jobPlacements(jobId) }),
          queryClient.invalidateQueries({ queryKey: qk.dash.tpo({}) }),
        ]);
      }
    },
  });
}

export function useTpoPlacementOptionsQuery(enabled = true) {
  return useQuery({
    queryKey: qk.tpo.options,
    queryFn: () => apiFetch<TpoPlacementOptionsResponse>(API_ROUTES.tpo.options),
    staleTime: 120_000,
    enabled,
  });
}

export function useTpoJobOptionsQuery(jobId: number, enabled = true) {
  return useQuery({
    queryKey: qk.tpo.jobOptions(jobId),
    queryFn: () => apiFetch<TpoJobOptionsResponse>(API_ROUTES.tpo.jobOptions(jobId)),
    staleTime: 30_000,
    enabled: enabled && Number.isFinite(jobId) && jobId > 0,
  });
}

export function useTpoStudentOptionsQuery(search: string, offset = 0, enabled = true) {
  return useQuery({
    queryKey: qk.tpo.studentOptions(search, offset),
    queryFn: ({ signal }) =>
      apiFetch<TpoStudentOptionsResponse>(API_ROUTES.tpo.studentOptions, {
        params: { search: search.trim(), offset },
        signal,
      }),
    placeholderData: keepPreviousData,
    staleTime: 60_000,
    enabled: enabled && search.trim().length >= 2,
  });
}

export function useTpoProgramOptionsQuery(
  filters: { degree_id?: number; search?: string; mode?: string; include_inactive?: boolean } = {},
  enabled = true,
) {
  return useQuery({
    queryKey: qk.tpo.programOptions(filters),
    queryFn: () =>
      apiFetch<TpoProgramOptionsResponse>(API_ROUTES.tpo.programOptions, {
        params: filters,
      }),
    staleTime: 300_000,
    enabled,
  });
}

export function useTpoSemesterOptionsQuery(
  programId?: number | null,
  batchYear?: number | null,
  enabled = true,
) {
  return useQuery({
    queryKey: qk.tpo.semesterOptions({ programId, batchYear }),
    queryFn: () =>
      apiFetch<TpoSemesterOptionsResponse>(API_ROUTES.tpo.semesterOptions, {
        params: {
          program_id: programId!,
          ...(batchYear ? { batch_year: batchYear } : {}),
        },
      }),
    staleTime: 60_000,
    enabled: enabled && Boolean(programId && programId > 0),
  });
}

export function useTpoFormOptionsQuery(jobId?: number | null, enabled = true) {
  return useQuery({
    queryKey: qk.tpo.formOptions(jobId),
    queryFn: () =>
      apiFetch<TpoFormOptionsResponse>(API_ROUTES.tpo.formOptions, {
        params: jobId ? { job_id: jobId } : undefined,
      }),
    staleTime: 300_000,
    enabled,
  });
}

export function useTpoReportOptionsQuery(enabled = true) {
  return useQuery({
    queryKey: qk.tpo.reportOptions,
    queryFn: () => apiFetch<TpoReportOptionsResponse>(API_ROUTES.tpo.reportOptions),
    staleTime: 300_000,
    enabled,
  });
}
