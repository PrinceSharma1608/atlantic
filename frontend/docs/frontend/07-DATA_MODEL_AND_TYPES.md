# 07 · Data Model, Types and Validation

TypeScript types mirror section B–H of `04-API_CONTRACT.md`. Documented account types come from the generated client; the rest live in `src/types/api.ts` until the backend ships them.

## Domain types (`src/types/domain.ts`)

```ts
export type Role = "student" | "tpo";

export interface User {
  id: string | number;
  email: string;
  role: Role;
  fullName: string;
  mustChangePassword: boolean;
  onboardingStep: number;       // 0..3
  onboardingComplete: boolean;
}

export type JobStatus = "open" | "closed" | "upcoming";
export type JobType = "full_time" | "internship" | "internship_ppo";

export interface Eligibility {
  eligible: boolean;
  reasons: string[];            // human-readable, shown verbatim
}

export interface JobSummary {
  id: number;
  company: { id: number; name: string; logoUrl: string | null };
  title: string;
  jobType: JobType;
  location: string;
  ctcLpa: number | null;
  stipendMonthly: number | null;
  deadline: string;             // ISO
  status: JobStatus;
  eligibility: Eligibility;
  applied: boolean;
}

export type ApplicationStatus =
  | "applied" | "shortlisted" | "in_process"
  | "selected" | "rejected" | "withdrawn";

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
```
Case convention: the API uses `snake_case`; `lib/api/client.ts` maps to `camelCase` in one place (a recursive key transformer) so components never see snake_case.

## Validation (`src/lib/validation`)

```ts
// email.ts — single source of truth; documented rule, adjustable in one place
export const MUJ_EMAIL_DOMAIN = "muj.manipal.edu";
export const STUDENT_EMAIL_REGEX = /^[A-Za-z]+\.24\d{8}@muj\.manipal\.edu$/i;
export const emailSchema = z
  .string().trim().toLowerCase()
  .regex(STUDENT_EMAIL_REGEX, "Use your MUJ email, e.g. name.2412345678@muj.manipal.edu");

// password.ts
export const passwordSchema = z.string()
  .min(10, "At least 10 characters")
  .regex(/[a-z]/, "Add a lowercase letter")
  .regex(/[A-Z]/, "Add an uppercase letter")
  .regex(/\d/, "Add a number");

export const otpSchema = z.string().regex(/^\d{7}$/, "Enter the 7-digit code");
```
The email regex is intentionally isolated so the batch prefix can change without touching components; it applies strictly to `/signup`, while `/login` accepts `@muj.manipal.edu` and `@jaipur.manipal.edu`. The backend remains authoritative for all validation; the frontend validation is for UX.

Other schemas: `personalDetailsSchema` (`fullName`, `phone`, `whatsappNumber`, `dateOfBirth`, `gender`, optional `personalEmail`), `linksSchema` (optional URLs, https only, pending backend support), `resumeFileSchema` (type `application/pdf`, ≤ 2 MB), `applySchema` (resume required, answers per question type), `supportRequestSchema`.

## Query keys (`src/lib/api/queryKeys.ts`)
```ts
export const qk = {
  me: ["me"] as const,
  dashboard: ["dashboard"] as const,
  profile: ["profile"] as const,
  academics: ["academics"] as const,
  completeness: ["completeness"] as const,
  resumes: ["resumes"] as const,
  cycles: ["cycles"] as const,
  jobs: { list: (f: object) => ["jobs", "list", f] as const,
          detail: (id: number) => ["jobs", "detail", id] as const },
  applications: { list: (f: object) => ["applications", f] as const,
                  detail: (id: number) => ["applications", id] as const },
  offers: ["offers"] as const,
  announcements: (cycle: number) => ["announcements", cycle] as const,
  notifications: (status: string) => ["notifications", status] as const,
  unread: ["notifications", "unread"] as const,
  calendar: (from: string, to: string) => ["calendar", from, to] as const,
};
```
Invalidation matrix:
| Mutation | Invalidate |
|---|---|
| apply | jobs.list, jobs.detail(id), applications, dashboard |
| withdraw | applications, jobs.detail, dashboard |
| upload/delete/primary resume | resumes, completeness |
| patch profile | profile, completeness, dashboard |
| mark read / read-all | notifications, unread, dashboard |
| accept/decline offer | offers, applications, dashboard |

## Formatting helpers
- Dates: `Intl.DateTimeFormat("en-IN")`, times in Asia/Kolkata, relative time for < 7 days.
- Money: CTC as `₹12.5 LPA`, stipend as `₹40,000 / month` using `en-IN`.
- CGPA: two decimals, tabular numerals.

## Mock data rules (`src/mocks`)
- Seed 30 jobs (mix of open/closed/upcoming, eligible/not), 6 applications at different stages, 12 notifications, 3 offers, 8 semesters of academics, 2 resumes.
- Handlers simulate latency (200–600 ms), pagination, 401 on missing cookie, and error toggles via `?mock_error=500` for testing error states.
- Mock account for local dev: `demo.2400000001@muj.manipal.edu` / `Demo@12345`.

## Sprint 02 · Biodata Types & Completeness
- Added `PersonalDetails`, `AcademicDetails`, `DegreeOption`, `ProgramOption`, `BiodataQualification`, `ResumeFile`, `UploadedFileRef`, and `ProfileCompleteness` in `src/types/domain.ts`, replacing superseded `/students/me/*` profile/resume types.
- `computeProfileCompleteness` (`src/lib/biodata/completeness.ts`) computes completeness purely client-side from the four `/biodata/*` GET responses, excluding optional `whatsapp_no`, `aadhaar_no`, `pan_no` and gating documents on `capabilities.fileManager`.

## Sprint 03 · Placement & TPO Types
- Added `PlacementJob`, `PlacementJobListResponse`, `ApplicationFieldConfig` (12 types), `ApplyJobGetResponse`, `ApplyJobPostResponse`, `EligibilityCriteriaConfig`, `RecruitmentRound`, `TpoJobSummary`, `TpoCreateJobPayload`, `TpoManageJobPayload`, `TpoApplicantsResponse`, and `TpoBulkApplicantActionPayload` in `src/types/domain.ts`.
- Added centralized `API_ROUTES` in `src/lib/api/routes.ts` and spreadsheet helpers (`buildApplicantsCsv`, `buildApplicantsXlsxBytes`, `parseRegNoSpreadsheet`, `buildBulkApplicantActionPayload`, `sanitizeSpreadsheetCell`) in `src/lib/utils/csv.ts`.
