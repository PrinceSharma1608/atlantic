import { publicEnv } from "./env";

/**
 * Single source of truth for real-vs-mocked backend capabilities in MUJ ATLANTIC.
 * Aligned with Disha Story.txt + origin/main (atlan/urls.py).
 */
export const capabilities = {
  realMode: !publicEnv.useMocks,
  mockModules: publicEnv.useMocks,

  // Real backend endpoints (Accounts, Biodata, Files, Notifications, Placements, TPO, Dash, Admin)
  authPublic: true,
  staffRoleSelection: true,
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
  notificationsFeed: true,
  tpoJobs: true,
  tpoCreateJob: true,
  tpoManageJob: true,
  tpoManageJobGet: true,
  tpoApplicants: true,
  tpoJobUpdates: true,
  tpoPlacements: true,
  tpoExcelImports: true,
  tpoBatchesAndSemesters: true,
  tpoCorrections: true,
  tpoReports: true,
  tpoAnnouncements: true,
  tpoDashboard: true,
  appAdminPortal: true,
  editAllowed: true,
  forcedFirstLoginChange: true,

  // Files & Aadhaar/PAN are now live on the backend (with optional E2E test override)
  fileManager:
    process.env.NEXT_PUBLIC_FORCE_DISABLE_FILE_MANAGER === "true"
      ? false
      : true,
  sensitiveIdentityEdit: true,
  maxSgpaSemester: 20,
  jwtRefresh: false,

  // Mock-only legacy modules (hidden in real mode)
  cgpaExcelImport: publicEnv.useMocks,
  calendarModule: publicEnv.useMocks,
  supportTicketsModule: publicEnv.useMocks,
  placementCyclesModule: publicEnv.useMocks,
  legacyOffersAcceptDecline: publicEnv.useMocks,
  profileLinks: false,
  profileAddressCategory: false,
} as const;

export type CapabilityKey = keyof typeof capabilities;
