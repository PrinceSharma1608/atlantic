export type Role = "student" | "tpo";

export interface User {
  id: string | number;
  email: string;
  role: Role;
  fullName: string;
  mustChangePassword: boolean;
  onboardingStep: number;
  onboardingComplete: boolean;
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

export interface JobRound {
  name: string;
  description?: string;
  scheduledAt: string | null;
}

export interface JobQuestion {
  id: number;
  label: string;
  type: "text" | "textarea" | "select" | "boolean";
  required: boolean;
  options?: string[];
}

export interface EligibilityRules {
  minCgpa: number | null;
  maxBacklogs: number | null;
  branches: string[];
  batches: number[];
  min10th: number | null;
  min12th: number | null;
}

export interface JobDetail extends JobSummary {
  description: string;
  rounds: JobRound[];
  eligibilityRules: EligibilityRules;
  questions: JobQuestion[];
  myApplication: Application | null;
}

export type ApplicationStatus =
  | "applied"
  | "shortlisted"
  | "in_process"
  | "selected"
  | "rejected"
  | "withdrawn";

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
  activeBacklogs: number;
  totalBacklogs: number;
  lateralEntry: boolean;
  educationGapYears: number;
  profileVerified: number;
  verifiedAt: string | null;
  semesterResults: AcademicSemesterResult[];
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
  specialization: string;
  mode: string;
  degreeCode: string;
  degreeName: string;
}

export type QualificationType =
  | "CLASS_10"
  | "CLASS_12"
  | "DIPLOMA"
  | "UG"
  | "PG"
  | "PHD"
  | "OTHER";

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
