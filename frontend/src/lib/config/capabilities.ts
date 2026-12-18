import { publicEnv } from "./env";

/**
 * Single source of truth for real-vs-mocked backend capabilities in MUJ ATLANTIC.
 * Real Sprint 02 endpoints stay enabled in both modes; unimplemented modules stay
 * cleanly gated so the UI shows "Coming soon" instead of firing failing requests.
 */
export const capabilities = {
  // Real Sprint 01/02/03 backend endpoints
  authPublic: true,
  biodataPersonal: true,
  biodataAcademic: true,
  biodataQualifications: true,
  biodataResumes: true,
  biodataDegrees: true,
  biodataPrograms: true,
  placementJobs: true,
  placementApply: true,
  tpoJobs: true,
  tpoCreateJob: true,
  tpoManageJob: true,
  tpoApplicants: true,

  // Capabilities gated until backend ships them (available in MSW mode when NEXT_PUBLIC_USE_MOCKS=true)
  fileManager: publicEnv.useMocks || publicEnv.fileManagerReady,
  firstLoginForcePassword: publicEnv.useMocks,
  tpoManageJobGet: publicEnv.useMocks,
  editAllowed: false,
  mockModules: publicEnv.useMocks,

  // Deferred profile fields with no backend schema yet
  profileLinks: false,
  profileAddressCategory: false,
} as const;

export type CapabilityKey = keyof typeof capabilities;
