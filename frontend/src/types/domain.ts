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

export interface StudentProfile {
  regNo: string;
  fullName: string;
  gender: string;
  dateOfBirth: string;
  mujEmail: string;
  phone: string;
  whatsappNumber: string;
  degree: DegreeInfo;
  specialization: string;
  mode: string;
  currentSemester: number;
  admissionYear: number;
  graduationYear: number;
  lateralEntry: boolean;
  educationGapYears: number;
  profileVerified: boolean;
  verifiedAt: string | null;
  qualifications: Qualification[];
  // Proposed fields without a backing table in database/models.py yet
  personalEmail: string;
  linkedinUrl: string;
  githubUrl: string;
  portfolioUrl: string;
  flag: {
    isFlagged: boolean;
    comment: string;
  };
}

/** Derive UI profile status badge from backend `profileVerified` + optional flag. */
export function deriveProfileStatus(
  profile: Pick<StudentProfile, "profileVerified" | "flag">,
): "verified" | "flagged" | "pending" {
  if (profile.profileVerified) return "verified";
  if (profile.flag.isFlagged) return "flagged";
  return "pending";
}

export interface SemesterRecord {
  semester: number;
  sgpa: number;
}

export interface StudentAcademics {
  cgpa: number;
  activeBacklogs: number;
  totalBacklogs: number;
  lateralEntry: boolean;
  educationGapYears: number;
  admissionYear: number;
  graduationYear: number;
  profileVerified: boolean;
  verifiedAt: string | null;
  // Proposed display metadata (not yet in database/models.py)
  updatedForSemester: number;
  updatedAt: string;
  semesters: SemesterRecord[];
}

export interface CompletenessItem {
  key: string;
  label: string;
  done: boolean;
  href: string;
}

export interface StudentCompleteness {
  percent: number;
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

export interface ResumeItem {
  id: number;
  name: string;
  createdAt: string;
  isPrimary: boolean;
  warnings: string[];
  sizeBytes: number;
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
