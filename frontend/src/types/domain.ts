export type Role = "student" | "tpo";
export type StaffRole = "TPO" | "HoD" | "HOD" | "Admin";

export interface User {
  id: string | number;
  email: string;
  role: Role;
  staffRole?: StaffRole | null;
  fullName: string;
  mustChangePassword: boolean;
  onboardingStep: number;
  onboardingComplete: boolean;
}

export type JobPostingStatus = "DRAFT" | "PUBLISHED" | "CLOSED" | "COMPLETED";

export type PlacementApplicationStatus =
  "APPLIED" | "SHORTLISTED" | "REJECTED" | "WITHDRAWN" | "SELECTED" | "PLACED" | "OFFER_DECLINED";

export type PlacementRuleType =
  "UNPLACED_ONLY" | "ALLOW_ALL" | "PACKAGE_MULTIPLIER" | "PACKAGE_INCREMENT" | "MINIMUM_PACKAGE";

export interface PlacementRuleConfig {
  type: PlacementRuleType;
  value?: number;
}

export interface EligibilityCriteriaConfig {
  graduationBatches?: number[];
  eligibleDegrees?: number[];
  eligiblePrograms?: number[];
  minCgpa?: number;
  min10thPercentage?: number;
  min12thPercentage?: number;
  minDiplomaPercentage?: number;
  maxActiveBacklogs?: number;
  maxTotalBacklogs?: number;
  maxEducationGapYears?: number;
  allowLateralEntry?: boolean;
  allowPlacedStudents?: boolean;
  allowUnverifiedStudents?: boolean;
  requireVerifiedProfile?: boolean;
  requireVerifiedCgpa?: boolean;
  requireVerifiedDocuments?: boolean;
  requireResume?: boolean;
  placementRule?: PlacementRuleConfig;
}

export type ApplicationFieldType =
  | "text"
  | "textarea"
  | "tel"
  | "number"
  | "email"
  | "url"
  | "date"
  | "select"
  | "radio"
  | "multiselect"
  | "checkbox"
  | "boolean";

export interface ApplicationFieldConfig {
  id: string;
  label: string;
  source?: "biodata" | "custom";
  field?: string;
  type?: ApplicationFieldType;
  required?: boolean;
  options?: string[];
  value?: string | number | boolean | string[] | null;
  readonly?: boolean;
}

export interface RecruitmentRound {
  description?: string;
  roundId: number;
  name: string;
  date?: string | null;
}

export interface PlacementJobUpdate {
  updateId: number;
  createdAt: string;
  fields: ApplicationFieldConfig[];
}

export interface PlacementJob {
  jobId: number;
  companyName: string;
  jobTitle: string;
  jobDescription: string | null;
  ctc: number | string | null;
  jobDetails: Record<string, unknown>;
  eligibilityCriteria: EligibilityCriteriaConfig;
  applicationFields: ApplicationFieldConfig[];
  recruitmentTimeline: RecruitmentRound[];
  updates: PlacementJobUpdate[];
  opensAt: string | null;
  closesAt: string | null;
  status: Exclude<JobPostingStatus, "DRAFT">;
  createdAt: string;
  updatedAt: string;
  isApplicationOpen: boolean;
  editAllowed?: boolean;
  editClosesAt?: string | null;
  editWindowOpen?: boolean;
}

export interface PlacementJobListResponse {
  totalJobs: number;
  jobs: PlacementJob[];
}

export interface ApplyJobGetResponse {
  jobId: number;
  companyName: string;
  jobTitle: string;
  isEligible: boolean;
  isApplicationOpen: boolean;
  alreadyApplied: boolean;
  applicationStatus: PlacementApplicationStatus | null;
  canApply: boolean;
  editAllowed?: boolean;
  editClosesAt?: string | null;
  canEdit?: boolean;
  applicationFields: ApplicationFieldConfig[];
}

export interface ApplyJobPostResponse {
  message: string;
  applicationId: number;
  jobId: number;
  status: PlacementApplicationStatus;
  appliedAt: string;
}

export interface TpoJobSummary {
  jobId: number;
  jobTitle: string;
  companyName: string;
  createdBy: string;
  status: JobPostingStatus;
  createdAt: string;
  totalApplications: number;
}

export interface TpoJobListResponse {
  totalJobs: number;
  jobs: TpoJobSummary[];
}

export interface TpoCreateJobPayload {
  companyName: string;
  jobTitle: string;
  jobDescription?: string | null;
  ctc?: number | null;
  jobDetails?: Record<string, unknown>;
  eligibilityCriteria?: EligibilityCriteriaConfig;
  applicationFields?: ApplicationFieldConfig[];
  recruitmentTimeline?: RecruitmentRound[];
  opensAt?: string | null;
  closesAt?: string | null;
  editAllowed?: boolean;
  editClosesAt?: string | null;
  status?: "DRAFT" | "PUBLISHED";
}

export interface TpoCreateJobResponse {
  message: string;
  jobId: number;
  status: "DRAFT" | "PUBLISHED";
}

export interface TpoManageJobPayload {
  companyName?: string;
  jobTitle?: string;
  jobDescription?: string | null;
  ctc?: number | null;
  jobDetails?: Record<string, unknown>;
  eligibilityCriteria?: EligibilityCriteriaConfig;
  applicationFields?: ApplicationFieldConfig[];
  recruitmentTimeline?: RecruitmentRound[];
  opensAt?: string | null;
  closesAt?: string | null;
  editAllowed?: boolean;
  editClosesAt?: string | null;
  status?: JobPostingStatus;
}

export interface TpoManageJobResponse {
  message: string;
  jobId: number;
  status: JobPostingStatus;
  updatedAt: string;
}

export interface TpoApplicantsColumn {
  key: string;
  label: string;
}

export type TpoApplicantRow = Record<string, string | number | boolean | string[] | null>;

export interface TpoApplicantsResponse {
  jobId: number;
  companyName: string;
  jobTitle: string;
  totalApplications: number;
  columns: TpoApplicantsColumn[];
  rows: TpoApplicantRow[];
}

export interface TpoBulkApplicantActionPayload {
  regNos: string[];
  status: "SHORTLISTED" | "REJECTED" | "SELECTED" | "OFFER_DECLINED";
  roundId?: number | null;
  rejectRemaining?: boolean;
}

export interface TpoBulkApplicantActionResponse {
  message: string;
  jobId: number;
  status: "SHORTLISTED" | "REJECTED" | "SELECTED" | "OFFER_DECLINED";
  roundId?: number | null;
  roundName?: string | null;
  updatedCount: number;
  rejectedRemainingCount?: number;
  updatedStudents: string[];
  rejectedStudents?: string[];
}

export type JobStatus = "open" | "closed" | "upcoming";
export type JobType = "full_time" | "internship" | "internship_ppo";

export interface Eligibility {
  eligible: boolean;
  reasons: string[];
}

export interface CompanyRef {
  id: number;
  name: string;
  logoUrl: string | null;
}

export interface JobSummary {
  id: number;
  company: CompanyRef;
  title: string;
  jobType: JobType;
  location: string;
  ctcLpa: number | null;
  stipendMonthly: number | null;
  deadline: string;
  status: JobStatus;
  eligibility: Eligibility;
  applied: boolean;
}

export type ApplicationStatus =
  "applied" | "shortlisted" | "in_process" | "selected" | "rejected" | "withdrawn";

export interface Stage {
  name: string;
  status: "pending" | "scheduled" | "passed" | "failed";
  scheduledAt: string | null;
}

export interface Application {
  id: number;
  job: Pick<JobSummary, "id" | "title" | "company">;
  status: ApplicationStatus;
  currentStage: string | null;
  stages: Stage[];
  appliedAt: string;
}

export interface Paginated<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

export interface DegreeInfo {
  code: string;
  name: string;
  level: string;
}

export interface Qualification {
  id: number;
  type: "10th" | "12th" | "diploma";
  institution: string;
  board: string;
  percentage: number | null;
  cgpa: number | null;
  scale: number | null;
  verified: boolean;
}

export interface PersonalDetails {
  regNo: string;
  name: string | null;
  email: string;
  personalEmail: string | null;
  phoneNo: string | null;
  whatsappNo: string | null;
  dateOfBirth: string | null;
  gender: string | null;
  aadhaarNo: string | null;
  panNo: string | null;
}

export interface AcademicSemesterResult {
  semester: number;
  sgpa: number | string | null;
}

export interface AcademicDetails {
  regNo: string;
  programId: number | null;
  degreeId: number | null;
  degreeCode: string | null;
  degreeName: string | null;
  specialization: string | null;
  mode: string | null;
  admissionYear: number | null;
  graduationYear: number | null;
  cgpa: number | string | null;
  calculatedCgpa?: number | string | null;
  officialCgpa?: number | string | null;
  activeBacklogs: number | null;
  totalBacklogs: number | null;
  lateralEntry: boolean | null;
  educationGapYears: number | null;
  profileVerified: number;
  verifiedAt: string | null;
  semesterResults: AcademicSemesterResult[];
  availableSemesters?: Array<{ semester: number; credits: number | string; enabled?: boolean }>;
}

export interface DegreeOption {
  degreeId: number;
  degreeCode: string;
  degreeName: string;
  level: string;
}

export interface ProgramOption {
  programId: number;
  degreeId: number;
  courseName?: string | null;
  specialization: string | null;
  mode: string;
  degreeCode: string;
  degreeName: string;
  maxSemesters?: number;
}

export type QualificationType = "CLASS_10" | "CLASS_12" | "DIPLOMA" | "UG" | "PG" | "PHD" | "OTHER";

export interface QualificationDocument {
  fileId: number;
  fileName: string;
  fileType: string;
  fileSize: number;
  uploadedAt: string;
}

export interface BiodataQualification {
  qualificationId: number;
  qualificationType: QualificationType;
  qualificationTitle: string | null;
  institutionName: string | null;
  boardOrUniversity: string | null;
  admissionYear: number | null;
  passingYear: number | null;
  percentage: number | string | null;
  cgpa: number | string | null;
  cgpaScale: number | string | null;
  verified: number;
  updatedAt: string;
  documents: QualificationDocument[];
}

export interface ResumeFile {
  fileId: number;
  fileName: string;
  fileType: string;
  fileSize: number;
  uploadedAt: string;
}

export interface UploadedFileRef {
  fileId: number;
  fileName: string;
  fileType: string;
  fileSize: number;
  uploadedAt: string;
}

export interface BiodataPersonalSaveResponse {
  message: string;
  updatedFields: string[];
}

export interface BiodataAcademicSaveResponse {
  message: string;
  updatedFields: string[];
  insertedSemesters: number[];
}

export interface BiodataQualificationSaveResponse {
  message: string;
  qualificationId: number;
  updatedFields: string[];
  attachedFiles: number[];
}

export interface BiodataResumeSaveResponse {
  message: string;
  attachedFiles: number[];
}

/** Derive UI profile verification badge from numeric `profileVerified` (0/1). */
export function deriveProfileStatus(
  academic: Pick<AcademicDetails, "profileVerified"> | null | undefined,
): "verified" | "pending" {
  return academic?.profileVerified === 1 ? "verified" : "pending";
}

export interface SemesterRecord {
  semester: number;
  sgpa: number;
}

export interface CompletenessItem {
  key: string;
  label: string;
  done: boolean;
  href: string;
}

export interface ProfileCompleteness {
  percent: number;
  completedCount: number;
  totalCount: number;
  items: CompletenessItem[];
}

export interface UpcomingItem {
  type: "deadline" | "test" | "interview";
  jobId: number;
  title: string;
  at: string;
}

export interface ActivityItem {
  id: number;
  text: string;
  at: string;
}

export interface StudentDashboard {
  activeDrives: number;
  applications: number;
  unreadNotifications: number;
  profileStatus: "pending" | "verified" | "flagged";
  upcoming: UpcomingItem[];
  recentActivity: ActivityItem[];
}

export interface PlacementCycle {
  id: number;
  name: string;
  startDate: string;
  endDate: string;
  enrolled: boolean;
  isActive: boolean;
}

export interface OfferItem {
  id: number;
  company: string;
  role: string;
  ctcLpa: number;
  status: "pending" | "accepted" | "declined" | "expired";
  respondBy: string;
  termsNote: string;
}

export interface AnnouncementItem {
  id: number;
  title: string;
  bodyHtmlSafe: string;
  postedAt: string;
  pinned: boolean;
  attachments: Array<{ name: string; url: string }>;
}

export interface NotificationItem {
  id: number;
  title: string;
  body: string;
  kind: "drive" | "application" | "offer" | "announcement" | "system";
  read: boolean;
  createdAt: string;
  href: string;
}

export interface CalendarEvent {
  id: number;
  type: "deadline" | "test" | "interview" | "event";
  title: string;
  startsAt: string;
  endsAt: string | null;
  jobId: number | null;
}

export type SupportCategory = "academic_correction" | "account" | "other";

export interface AcademicImportError {
  row: number;
  regNo?: string;
  column?: string;
  message: string;
}

export interface AcademicImportRowChange {
  regNo: string;
  field: string;
  previous: string | number | null;
  next: string | number | null;
}

export interface AcademicImportMappedRow {
  regNo: string;
  cgpa: number | null;
  activeBacklogs: number;
  totalBacklogs: number;
  semesters: SemesterRecord[];
  qualifications: Array<Omit<Qualification, "id">>;
}

export interface AcademicImportDryRun {
  dryRun: true;
  fileName: string;
  rowsTotal: number;
  rowsValid: number;
  rowsInvalid: number;
  mappedColumns: string[];
  errors: AcademicImportError[];
  changes: AcademicImportRowChange[];
  previewRows: AcademicImportMappedRow[];
}

export interface AcademicImportCommitResult {
  dryRun: false;
  importId: number;
  fileName: string;
  rowsTotal: number;
  rowsUpdated: number;
  createdAt: string;
}

export interface AcademicImportHistoryItem {
  id: number;
  fileName: string;
  uploadedBy: string;
  rowsTotal: number;
  rowsUpdated: number;
  errorsCount: number;
  status: "completed" | "partial" | "failed";
  createdAt: string;
}

export interface AdminStudentItem {
  regNo: string;
  fullName: string;
  mujEmail: string;
  degree: DegreeInfo;
  specialization: string;
  mode: string;
  currentSemester: number;
  admissionYear: number;
  graduationYear: number;
  cgpa: number | null;
  activeBacklogs: number;
  totalBacklogs: number;
  lateralEntry: boolean;
  educationGapYears: number;
  profileVerified: boolean;
  verifiedAt: string | null;
  semesters: SemesterRecord[];
  qualifications: Qualification[];
  flag: {
    isFlagged: boolean;
    comment: string;
  };
}

// ---------------------------------------------------------------------------
// Guide v2 Real Endpoints (Student Applications, Placements, Corrections, TPO, Dash)
// ---------------------------------------------------------------------------

export interface ApplicationRoundRef {
  roundId: number;
  name: string;
  date?: string | null;
}

export interface MyApplicationSummary {
  applicationId: number;
  jobId: number;
  companyName: string;
  jobTitle: string;
  ctc: number | null;
  jobStatus: JobPostingStatus;
  status: PlacementApplicationStatus;
  currentRound: ApplicationRoundRef | null;
  currentRoundId: number | null;
  appliedAt: string;
  updatedAt: string;
  withdrawnAt: string | null;
  editAllowed: boolean;
  editClosesAt: string | null;
  canEdit: boolean;
  canWithdraw: boolean;
  canDeclineOffer?: boolean;
  advertisedCtc?: number | null;
  confirmedCtc?: number | null;
  pendingUpdatesCount: number;
}

export interface MyApplicationsListResponse {
  totalApplications: number;
  applications: MyApplicationSummary[];
}

export interface ApplicationStatusHistoryEntry {
  status: PlacementApplicationStatus;
  roundId?: number | null;
  roundName?: string | null;
  changedAt?: string;
  at?: string;
  by?: string;
}

export interface MyApplicationDetail extends MyApplicationSummary {
  jobDescription: string | null;
  jobDetails: Record<string, unknown>;
  recruitmentTimeline: RecruitmentRound[];
  answers: Record<string, unknown>;
  statusHistory: ApplicationStatusHistoryEntry[];
  completedUpdates: string[];
  applicationFields: ApplicationFieldConfig[];
}

export interface ApplicationUpdatePrompt {
  updateId: string;
  createdAt: string;
  fields: ApplicationFieldConfig[];
}

export interface ApplicationUpdatesResponse {
  jobId: number;
  applicationId: number;
  totalPendingUpdates: number;
  updates: ApplicationUpdatePrompt[];
}

export interface MyPlacementItem {
  placementId: number;
  jobId: number;
  companyName: string;
  jobTitle: string;
  ctc: number | null;
  stipend: number | null;
  placementDetails: Record<string, unknown>;
  placedAt: string;
}

export interface MyPlacementsResponse {
  isPlaced: boolean;
  totalPlacements: number;
  highestCtc: number | null;
  placements: MyPlacementItem[];
}

export type CorrectionRequestStatus = "PENDING" | "RESOLVED" | "REJECTED";

export interface CorrectionRequestItem {
  requestId: number;
  regNo: string;
  reason: string;
  requestedChanges: Record<string, unknown>;
  status: CorrectionRequestStatus;
  createdAt: string;
  resolvedAt: string | null;
  resolvedBy: string | null;
  remark: string | null;
  resolution?: Record<string, unknown> | null;
}

export interface CorrectionRequestsListResponse {
  count: number;
  limit: number;
  offset: number;
  requests: CorrectionRequestItem[];
}

export interface TpoManageJobDetail extends Omit<PlacementJob, "status"> {
  status: JobPostingStatus;
  createdBy: string;
  totalApplications?: number;
}

export interface TpoJobPlacementRow {
  placementId: number;
  regNo: string;
  jobId: number;
  ctc: number | null;
  stipend: number | null;
  placementDetails: Record<string, unknown>;
  placedAt: string;
  updatedAt: string;
  name: string | null;
}

export interface TpoJobPlacementsResponse {
  jobId: number;
  totalPlacements: number;
  rows: TpoJobPlacementRow[];
}

export interface TpoStudentProfileResponse {
  regNo: string;
  email: string;
  personal: Omit<PersonalDetails, "regNo" | "email" | "aadhaarNo" | "panNo"> | null;
  academic: AcademicDetails | null;
  qualifications: BiodataQualification[];
}

export interface TpoReportFilters {
  placement_status?: string;
  batches?: number[];
  graduation_years?: number[];
  degree_ids?: number[];
  program_ids?: number[];
  companies?: string[];
  job_ids?: number[];
  job_types?: string[];
  placed?: boolean;
  is_placed?: boolean;
  batch?: number;
  degree_id?: number;
  program_id?: number;
  job_id?: number;
  min_cgpa?: number;
  max_cgpa?: number;
  max_active_backlogs?: number;
  min_ctc?: number;
  max_ctc?: number;
  from_date?: string;
  to_date?: string;
  date_from?: string;
  date_to?: string;
  profile_verified?: number;
}

export interface TpoReportResponse {
  overallSummary?: Record<string, unknown>;
  filteredSummary?: Record<string, unknown>;
  generatedAt: string;
  filters: Record<string, unknown>;
  groupBy: string | null;
  summary: Record<string, unknown>;
  groupedStatistics: Array<Record<string, unknown>>;
  totalRows: number;
  rows: Array<Record<string, unknown>>;
}

export interface TpoAnnouncementResponse {
  notificationId: number;
  type: string;
  title: string;
  message: string;
  recipients: Record<string, unknown>;
  createdAt: string;
}

export interface StudentDashboardV2 {
  generatedAt?: string;
  studentOverview: {
    regNo: string;
    name: string | null;
    email: string;
    degreeName: string | null;
    programId: number | null;
    specialization: string | null;
    graduationYear: number | null;
    cgpa: number | string | null;
    profileCompletion: number;
    profileVerified: number | null;
    placementStatus: string;
    highestCtc: number | null;
    eligibleJobs: number;
    totalApplications: number;
    activeApplications: number;
    confirmedOffers: number;
    pendingUpdatesCount: number;
    pendingActionsCount: number;
  };
  profileCompletion: {
    completedKeys?: string[];
    percentage: number;
    totalFields: number;
    completedFields: number;
    missingFields?: string[];
  };
  verification: {
    profileVerified: number | null;
    verifiedAt: string | null;
    verifiedQualifications?: number;
    totalQualifications?: number;
    pendingCorrections?: number;
    latestCorrectionStatus?: string | null;
  };
  academicPerformance: {
    activeBacklogs: number | null;
    totalBacklogs: number | null;
    officialCgpa?: number | string | null;
    calculatedCgpa?: number | string | null;
    missingFields?: string[];
    cgpa: number | string | null;
    semesterResults: AcademicSemesterResult[];
    trend?: string | null;
  };
  jobStatistics?: Record<string, number>;
  applicationStatistics?: Record<string, number>;
  announcements?: StudentNotificationItem[];
  placementStatistics?: {
    averageCtc?: number | null;
    medianCtc?: number | null;
    lowestCtc?: number | null;
    totalPackages?: number;
    awaitingPlacementConfirmation?: number;
    placementStatus: string;
    confirmedOffers?: number;
    highestCtc: number | null;
  };
  recommendedJobs: Array<{
    jobId: number;
    companyName: string;
    jobTitle: string;
    ctc: number | null;
    closesAt: string | null;
    isEligible?: boolean;
    alreadyApplied?: boolean;
  }>;
  upcomingRounds: Array<{
    jobId: number;
    companyName: string;
    jobTitle: string;
    roundId: number;
    roundName: string;
    date: string;
    venue?: string | null;
  }>;
  upcomingDeadlines: Array<{
    jobId: number;
    companyName: string;
    jobTitle: string;
    closesAt: string;
    hoursRemaining?: number;
  }>;
  pendingUpdatesCount?: number;
  pendingUpdates?: Array<{
    jobId: number;
    updateId: number;
    companyName: string;
    jobTitle: string;
    fields: Array<{ id: string; label: string; required: boolean }>;
  }>;
  editableApplications?: Array<{
    jobId: number;
    companyName: string;
    jobTitle: string;
    status: string;
  }>;
  pendingActionsCount?: number;
  pendingActions: Array<{
    companyName?: string;
    type: string;
    title: string;
    description?: string;
    href?: string;
    jobId?: number;
  }>;
  recentActivity: Array<{
    type?: string;
    title?: string;
    at?: string;
    companyName?: string;
    jobTitle?: string;
    timestamp?: string;
    status?: string;
    jobId?: number;
  }>;
  placementOffers: (MyPlacementItem & {
    confirmedCtc?: number | null;
    advertisedCtc?: number | null;
  })[];
}

export interface TpoDashboardV2 {
  generatedAt?: string;
  filters: Record<string, unknown>;
  students: {
    totalRegistered: number;
    totalActiveAccounts: number;
    totalVerified: number;
    totalUnverified: number;
    totalPlaced: number;
    totalUnplaced: number;
    placementPercentage: number;
    studentsWithApplications: number;
    studentsPlacedInPeriod: number;
  };
  recruitment: {
    totalJobs: number;
    draftJobs: number;
    publishedJobs: number;
    activeJobs: number;
    scheduledJobs: number;
    closedJobs?: number;
    completedJobs?: number;
  };
  applications: Record<string, number>;
  packages: {
    highestCtc: number | null;
    lowestCtc: number | null;
    averageCtc: number | null;
    medianCtc: number | null;
    totalPackages: number;
  };
  offerPackages?: {
    highestCtc: number | null;
    lowestCtc: number | null;
    averageCtc: number | null;
    medianCtc: number | null;
    totalPackages: number;
  };
  verification: {
    approved: number;
    unverified: number;
    pending: number | null;
    rejected: number | null;
    verificationPercentage: number;
  };
  departmentWise: Array<{
    programId: number | null;
    degreeId: number | null;
    degreeName: string | null;
    specialization: string | null;
    totalStudents: number;
    placedStudents: number;
    unplacedStudents: number;
    placementPercentage: number;
    averageCtc: number | null;
    highestCtc: number | null;
  }>;
  monthlyPlacements: Array<{
    month: string;
    placedStudents: number;
    confirmedOffers: number;
  }>;
  packageDistribution: Array<{ range?: string; bucket?: string; count: number }>;
  multipleOfferStatistics: {
    totalConfirmedOffers: number;
    studentsWithSingleOffer: number;
    studentsWithMultipleOffers: number;
    maximumOffersPerStudent: number;
    offerDistribution: Array<{ numberOfOffers: number; studentCount: number }>;
  };
  recentRecruitmentActivity: Array<{
    applicationId: number;
    jobId: number;
    companyName: string;
    jobTitle: string;
    regNo: string;
    status: string;
    currentRound: number | null;
    roundName: string | null;
    updatedAt: string;
  }>;
}

// ---------------------------------------------------------------------------
// Disha Story Complete Flows (Files, Notifications, Batches, Semesters, Imports, App Admin)
// ---------------------------------------------------------------------------

export interface FileRecordItem {
  fileId: number;
  fileName: string;
  fileType: string;
  fileSize: number;
  uploadedAt: string;
  downloadUrl?: string | null;
  url?: string | null;
  expiresIn?: number;
}

export interface StudentNotificationItem {
  notificationId: number;
  type: string;
  title: string;
  message: string;
  createdAt: string;
  jobId?: number | null;
}

export interface StudentNotificationsResponse {
  notifications: StudentNotificationItem[];
  hasMore: boolean;
  limit?: number;
  offset?: number;
}

export interface RegistrationBatchItem {
  batchYear: number;
  enabled: boolean;
  updatedAt?: string | null;
  updatedBy?: string | null;
}

export interface SemesterSettingItem {
  batchYear: number;
  programId: number;
  semester: number;
  credits: number | string;
  enabled: boolean;
}

export interface SemesterSettingsResponse {
  maxSemesters?: number;
  settings: SemesterSettingItem[];
}

export interface ExcelImportPreviewRow {
  rowNumber: number;
  regNo: string;
  status?: string;
  roundId?: number | null;
  ctc?: number | null;
  stipend?: number | null;
  errors?: string[];
}

export interface ExcelImportPreviewResponse {
  mode: "preview" | "confirm";
  previewToken?: string;
  counts?: Record<string, number>;
  rows?: ExcelImportPreviewRow[];
  rejectedRemaining?: string[];
  errors?: Array<{ row: number; message: string }>;
  updatedCount?: number;
  confirmedCount?: number;
}

export interface AdminDashboardResponse {
  generatedAt: string;
  totalRegistered: number;
  students: {
    registered: number;
    active: number;
    inactive: number;
    registeredLast7Days: number;
    verifiedActive: number;
  };
  staff: {
    registered: number;
    pendingRole: number;
    tpo: number;
    hod: number;
    admin: number;
  };
  jobs: {
    total: number;
    openNow: number;
    draft: number;
    published: number;
    closed: number;
    completed: number;
  };
  applications: {
    total: number;
    awaitingConfirmation: number;
  };
  placements: {
    confirmedOffers: number;
    placedStudents: number;
    placementPercentage: number;
  };
  pendingCorrections: number;
  feedback: {
    total: number;
    feedback: number;
    issues: number;
  };
}

export interface AdminFeedbackItem {
  feedbackId: number;
  type: "ISSUE" | "FEEDBACK";
  title: string;
  message: string;
  page: string | null;
  reporterRole: string;
  reporterId: string;
  createdAt: string;
}

export interface AdminFeedbackInboxResponse {
  counts: {
    total: number;
    feedback: number;
    issues: number;
  };
  limit: number;
  offset: number;
  hasMore: boolean;
  results: AdminFeedbackItem[];
}

export interface BiodataOptionsProgram {
  programId: number;
  degreeId: number;
  degreeCode: string;
  degreeName: string;
  courseName: string;
  specialization: string | null;
  mode: string;
  maxSemesters: number;
  isActive: boolean;
  label: string;
}

export interface BiodataOptionsResponse {
  degrees: DegreeOption[];
  modes: string[];
  programs: BiodataOptionsProgram[];
  qualificationTypes: QualificationType[];
  currentProgramId: number | null;
  availableSemesters: Array<{ semester: number; credits: number | string }>;
}

export interface TpoOptionJob {
  jobId: number;
  companyName: string;
  company: string;
  jobTitle: string;
  jobType: string | null;
  status: string;
  opensAt: string | null;
  closesAt: string | null;
  posted: boolean;
  canUpdateResults: boolean;
  label: string;
}

export interface TpoPlacementOptionsResponse {
  companies: string[];
  jobs: TpoOptionJob[];
  jobTypes: string[];
  degrees: DegreeOption[];
  programs: BiodataOptionsProgram[];
  modes?: string[];
  batches: number[];
  graduationYears: number[];
}

export interface TpoJobOptionAction {
  label: string;
  status: string;
  roundId: number | null;
  sourceStatus: string;
  sourceRoundId: number | null;
  regNos: string[];
}

export interface TpoJobOptionCandidate {
  regNo: string;
  name: string | null;
  status: string;
  currentRound: number | null;
  blockedReasons: string[];
}

export interface TpoJobOptionsResponse {
  jobId: number;
  companyName: string;
  jobTitle: string;
  status: string;
  rounds: Array<{
    roundId: number;
    name: string;
    date?: string | null;
    description?: string | null;
  }>;
  actions: TpoJobOptionAction[];
  candidates: TpoJobOptionCandidate[];
}

export interface TpoStudentOptionsResponse {
  results: Array<{ regNo: string; name: string | null }>;
  hasMore: boolean;
  offset: number;
}

export interface TpoProgramOptionsResponse {
  degrees: DegreeOption[];
  modes: string[];
  programs: BiodataOptionsProgram[];
}

export interface TpoSemesterOptionsResponse {
  programId: number;
  maxSemesters: number;
  batches: number[];
  batchYear: number | null;
  semesters: Array<{
    semester: number;
    label: string;
    configured: boolean;
    enabled: boolean;
    credits: number | string | null;
  }>;
}

export interface TpoFormOptionsResponse {
  biodataFields: Array<{
    id: string;
    label: string;
    source: "biodata";
    field: string;
    type: string;
  }>;
  customTypes: string[];
  placementRules: string[];
  applicationStatuses: string[];
  usedFieldIds: string[];
}

export interface TpoReportOptionsResponse {
  columns: string[];
  student: { groupBy: string[]; placementStatus: string[] };
  company: { groupBy: string[]; placementStatus: string[] };
}
