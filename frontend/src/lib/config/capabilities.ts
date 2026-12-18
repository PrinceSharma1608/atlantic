import { publicEnv } from "./env";

/**
 * Single source of truth for real-vs-mocked backend capabilities in MUJ ATLANTIC.
 * Aligned with docs/FRONTEND_INTEGRATION_GUIDE.md (origin/main 9dbc21a).
 */
export const capabilities = {
  realMode: !publicEnv.useMocks,
  mockModules: publicEnv.useMocks,

  // Real Sprint 01/02/03 & Guide v2 backend endpoints
  authPublic: true,
  biodataPersonal: true,
  biodataAcademic: true,
  biodataQualifications: true,
  biodataResumes: true,
  biodataDegrees: true,
  biodataPrograms: true,
  biodataCorrections: true,
  placementJobs: true,
  placementApply: true,
  studentApplications: true,
  studentApplicationEditWithdraw: true,
  studentApplicationUpdates: true,
  studentPlacements: true,
  studentDashboard: true,
  tpoJobs: true,
  tpoCreateJob: true,
  tpoManageJob: true,
  tpoManageJobGet: true,
  tpoApplicants: true,
  tpoJobUpdates: true,
  tpoPlacements: true,
  tpoCorrections: true,
  tpoReports: true,
  tpoAnnouncements: true,
  tpoDashboard: true,
  editAllowed: true,
  forcedFirstLoginChange: true,

  // Gated / Mock-only modules
  fileManager:
    process.env.NEXT_PUBLIC_FORCE_DISABLE_FILE_MANAGER === "true"
      ? false
      : publicEnv.useMocks || publicEnv.fileManagerReady,
  sensitiveIdentityEdit: publicEnv.useMocks,
  maxSgpaSemester: publicEnv.useMocks ? 8 : 5,
  jwtRefresh: false,
  notificationsFeed: publicEnv.useMocks,
  cgpaExcelImport: publicEnv.useMocks,
  calendarModule: publicEnv.useMocks,
  supportTicketsModule: publicEnv.useMocks,
  placementCyclesModule: publicEnv.useMocks,
  legacyOffersAcceptDecline: publicEnv.useMocks,
  profileLinks: false,
  profileAddressCategory: false,
} as const;

export type CapabilityKey = keyof typeof capabilities;
