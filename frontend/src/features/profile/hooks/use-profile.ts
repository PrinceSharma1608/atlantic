"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api/client";
import { qk } from "@/lib/api/queryKeys";
import { API_ROUTES } from "@/lib/api/routes";
import { capabilities } from "@/lib/config/capabilities";
import type {
  AcademicDetails,
  AcademicSemesterResult,
  BiodataAcademicSaveResponse,
  BiodataOptionsResponse,
  BiodataPersonalSaveResponse,
  BiodataQualification,
  BiodataQualificationSaveResponse,
  BiodataResumeSaveResponse,
  DegreeOption,
  FileRecordItem,
  PersonalDetails,
  PlacementCycle,
  ProgramOption,
  QualificationType,
  ResumeFile,
  SupportCategory,
  UploadedFileRef,
} from "@/types/domain";

export type PersonalDetailsSavePayload = Partial<
  Pick<
    PersonalDetails,
    | "name"
    | "personalEmail"
    | "phoneNo"
    | "whatsappNo"
    | "dateOfBirth"
    | "gender"
    | "aadhaarNo"
    | "panNo"
  >
>;

export type AcademicDetailsSavePayload = Partial<{
  programId: number;
  admissionYear: number;
  graduationYear: number;
  lateralEntry: boolean;
  educationGapYears: number;
  activeBacklogs: number;
  totalBacklogs: number;
  semesterResults: Array<Pick<AcademicSemesterResult, "semester"> & { sgpa: number }>;
}>;

export type QualificationSavePayload = {
  qualificationId?: number;
  qualificationType?: QualificationType;
  qualificationTitle?: string;
  institutionName?: string;
  boardOrUniversity?: string;
  admissionYear?: number;
  passingYear?: number;
  percentage?: number;
  cgpa?: number;
  cgpaScale?: number;
  fileIds?: number[];
};

export function useBiodataOptionsQuery(
  filters: { degree_id?: number; search?: string; mode?: string } = {},
  enabled = true,
) {
  return useQuery({
    queryKey: qk.biodata.options(filters),
    queryFn: () =>
      apiFetch<BiodataOptionsResponse>(API_ROUTES.biodata.options, {
        params: filters,
      }),
    staleTime: 300_000,
    enabled,
  });
}

export function usePersonalDetailsQuery(enabled = true) {
  return useQuery({
    queryKey: qk.biodata.personal,
    queryFn: () => apiFetch<PersonalDetails>(API_ROUTES.biodata.personal),
    staleTime: 60_000,
    enabled: enabled && capabilities.biodataPersonal,
  });
}

export function useAcademicDetailsQuery(enabled = true) {
  return useQuery({
    queryKey: qk.biodata.academic,
    queryFn: () => apiFetch<AcademicDetails>(API_ROUTES.biodata.academic),
    staleTime: 60_000,
    enabled: enabled && capabilities.biodataAcademic,
  });
}

export function useDegreesQuery(enabled = true) {
  return useQuery({
    queryKey: qk.biodata.degrees,
    queryFn: () => apiFetch<DegreeOption[]>(API_ROUTES.biodata.degrees),
    staleTime: 300_000,
    enabled: enabled && capabilities.biodataDegrees,
  });
}

export function useProgramsQuery(degreeId?: number | null, enabled = true) {
  return useQuery({
    queryKey: qk.biodata.programs(degreeId),
    queryFn: () =>
      apiFetch<ProgramOption[]>(API_ROUTES.biodata.programs, {
        params: degreeId ? { degree_id: degreeId } : undefined,
      }),
    staleTime: 300_000,
    enabled:
      enabled && capabilities.biodataPrograms && (degreeId === undefined || degreeId !== null),
  });
}

export function useQualificationsQuery(enabled = true) {
  return useQuery({
    queryKey: qk.biodata.qualifications,
    queryFn: () => apiFetch<BiodataQualification[]>(API_ROUTES.biodata.qualifications),
    staleTime: 60_000,
    enabled: enabled && capabilities.biodataQualifications,
  });
}

export function useResumesQuery(enabled = true) {
  return useQuery({
    queryKey: qk.biodata.resumes,
    queryFn: () => apiFetch<ResumeFile[]>(API_ROUTES.biodata.resumes),
    staleTime: 60_000,
    enabled: enabled && capabilities.biodataResumes,
  });
}

export function useCyclesQuery() {
  return useQuery({
    queryKey: qk.cycles,
    queryFn: () => apiFetch<PlacementCycle[]>("/cycles/"),
    staleTime: 300_000,
    enabled: capabilities.mockModules,
  });
}

export function useSavePersonalDetailsMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: PersonalDetailsSavePayload) =>
      apiFetch<BiodataPersonalSaveResponse>(API_ROUTES.biodata.personal, {
        method: "POST",
        body: payload,
      }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: qk.biodata.personal }),
        queryClient.invalidateQueries({ queryKey: qk.me }),
        queryClient.invalidateQueries({ queryKey: qk.dashboard }),
        queryClient.invalidateQueries({ queryKey: qk.dash.student }),
      ]);
    },
  });
}

export function useSaveAcademicDetailsMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: AcademicDetailsSavePayload) =>
      apiFetch<BiodataAcademicSaveResponse>(API_ROUTES.biodata.academic, {
        method: "POST",
        body: payload,
      }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: qk.biodata.academic }),
        queryClient.invalidateQueries({ queryKey: qk.dashboard }),
        queryClient.invalidateQueries({ queryKey: qk.dash.student }),
      ]);
    },
  });
}

export function useSaveQualificationMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: QualificationSavePayload) =>
      apiFetch<BiodataQualificationSaveResponse>(API_ROUTES.biodata.qualifications, {
        method: "POST",
        body: payload,
      }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: qk.biodata.qualifications }),
        queryClient.invalidateQueries({ queryKey: qk.dashboard }),
        queryClient.invalidateQueries({ queryKey: qk.dash.student }),
      ]);
    },
  });
}

export function useDeleteQualificationMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (qualificationId: number) =>
      apiFetch<{ message: string; qualificationId: number }>(API_ROUTES.biodata.qualifications, {
        method: "DELETE",
        // Proxy forwards search params verbatim, so use backend query key `qualification_id`.
        params: { qualification_id: qualificationId },
      }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: qk.biodata.qualifications }),
        queryClient.invalidateQueries({ queryKey: qk.dashboard }),
        queryClient.invalidateQueries({ queryKey: qk.dash.student }),
      ]);
    },
  });
}

export function useFilesListQuery(enabled = true) {
  return useQuery({
    queryKey: qk.files,
    queryFn: () => apiFetch<FileRecordItem[]>(API_ROUTES.files.list),
    staleTime: 60_000,
    enabled: enabled && capabilities.fileManager,
  });
}

export function useUploadFileMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (file: File) => {
      const formData = new FormData();
      formData.append("file", file);
      return apiFetch<UploadedFileRef>(API_ROUTES.files.upload, {
        method: "POST",
        body: formData,
      });
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: qk.files });
    },
  });
}

export function useViewFileMutation() {
  return useMutation({
    mutationFn: (fileId: number) => apiFetch<FileRecordItem>(API_ROUTES.files.detail(fileId)),
  });
}

export function useDeleteFileMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (fileId: number) =>
      apiFetch<{ message: string; fileId: number }>(API_ROUTES.files.detail(fileId), {
        method: "DELETE",
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: qk.files });
    },
  });
}

export function useUploadResumesMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (files: File[]) => {
      const formData = new FormData();
      for (const file of files) {
        formData.append("files", file);
      }
      return apiFetch<{ message: string; attachedFiles: number[] }>(
        API_ROUTES.biodata.resumesUpload,
        {
          method: "POST",
          body: formData,
        },
      );
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: qk.biodata.resumes }),
        queryClient.invalidateQueries({ queryKey: qk.files }),
        queryClient.invalidateQueries({ queryKey: qk.dash.student }),
      ]);
    },
  });
}

export function useDeleteResumeWithFileMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (fileId: number) =>
      apiFetch<{ message: string; fileId: number; fileRecordDeleted: boolean }>(
        API_ROUTES.biodata.resumeFile(fileId),
        { method: "DELETE" },
      ),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: qk.biodata.resumes }),
        queryClient.invalidateQueries({ queryKey: qk.files }),
        queryClient.invalidateQueries({ queryKey: qk.dash.student }),
      ]);
    },
  });
}

export function useSaveResumeMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (fileIds: number[]) =>
      apiFetch<BiodataResumeSaveResponse>(API_ROUTES.biodata.resumes, {
        method: "POST",
        body: { fileIds },
      }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: qk.biodata.resumes }),
        queryClient.invalidateQueries({ queryKey: qk.dashboard }),
        queryClient.invalidateQueries({ queryKey: qk.dash.student }),
      ]);
    },
  });
}

export function useDeleteResumeMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (fileId: number) =>
      apiFetch<{ message: string; fileId: number }>(API_ROUTES.biodata.resumes, {
        method: "DELETE",
        // Proxy forwards search params verbatim, so use backend query key `file_id`.
        params: { file_id: fileId },
      }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: qk.biodata.resumes }),
        queryClient.invalidateQueries({ queryKey: qk.dashboard }),
        queryClient.invalidateQueries({ queryKey: qk.dash.student }),
      ]);
    },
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
