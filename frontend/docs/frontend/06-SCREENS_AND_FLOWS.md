# 06 · Screens and Flows

Every screen has a **Desktop** and a **Mobile** layout. Neither is derived from the other. Breakpoint for the switch is `lg` (1024) for shell/master-detail and `md` (768) for tables/dialogs.

## Route map
| Route | Guard | Notes |
|---|---|---|
| `/login`, `/signup`, `/forgot-password/*` | public (redirect to `/home` if signed in) | |
| `/first-login/set-password` | authed, `must_change_password` | |
| `/onboarding` | authed student, `!onboarding_complete` | |
| `/home`, `/jobs`, `/jobs/[id]`, `/applications`, `/calendar`, `/notifications`, `/announcements`, `/profile`, `/offers`, `/help` | authed student, onboarding complete | |
| `/admin/*` | authed admin | phase 4 |

Post-login routing: `must_change_password` → set-password; `!onboarding_complete` → onboarding; else `next` param or `/home`.

---

## Auth screens

### /login
- **Desktop:** split screen. Left: campus image with dark gradient and welcome copy. Right: card with MUJ ATLANTIC logo, email field, password field (label above input, show/hide), "Forgot password?" aligned right on the label row, primary "Log in" button, link "New here? Get your password".
- **Mobile:** single column over a blurred, darkened image (small WebP); card fills width with 16 px gutters; same fields; sticky-safe keyboard handling (button not hidden by keyboard).
- Behavior: Zod validation on blur; submit disabled while pending; generic error "Invalid email or password"; 429 shows countdown.

### /signup
- Field: MUJ email with inline format hint `name.2412345678@muj.manipal.edu` and live validation against the regex in `lib/validation/email.ts`.
- Success: "Check your inbox" panel with the email, "Resend" (60 s cooldown), and a "Go to login" link.
- 409: "This email is already registered" with Log in / Reset password buttons.
- 503: "We couldn't send the email. Try again."
- Desktop split layout; mobile single column.

### /forgot-password → /verify → /new
1. Email → `POST /accounts/resetpw/`.
2. OTP: 6 boxes, numeric keypad on mobile (`inputmode="numeric"`, `autocomplete="one-time-code"`), paste support, 5:00 countdown, resend after expiry. Calls `/accounts/validate/`.
3. New password with strength meter and confirm field → `/accounts/newpw/` (carries email + otp in memory, never in the URL). Success → `/login` with a success toast.
- Desktop: centered card with a 3-step stepper header. Mobile: full-screen steps, sticky action button.

### /first-login/set-password
Calls `/accounts/change-password/` (proposed). Current password pre-filled hint: "the one we emailed you". Same strength rules. Success → onboarding.

---

## Onboarding (`/onboarding`)
Three steps, saved per step (resumable via `onboarding_step`):
1. **Personal details:** full name (prefilled), gender, phone, personal email.
2. **Links:** LinkedIn, GitHub, portfolio (all optional, URL validation).
3. **Resume:** drop zone (PDF, ≤ 2 MB), file name display, "Set as primary" checked by default. Skip allowed with a warning that applying needs a resume.
- Desktop: left vertical stepper + form card. Mobile: top progress bar "Step 2 of 3", full-width fields, sticky "Continue".
- Exit confirmation if unsaved changes.

---

## Student app

### /home
Content:
- Header: "Hi, {first name}" + date.
- Stat cards: Active Drives, Applications, New Notifications (all from `/students/me/dashboard/`, each links to its list), Profile Completeness (ring with %, click → checklist).
- "Up next" list: deadlines, tests, interviews (next 7 days) with relative times.
- "Application status" strip: latest 3 applications with stage badge.
- "Complete your profile" card if completeness < 100%, listing the exact missing items.
- **Desktop:** stats 4-up; below, two columns (Up next | Applications). **Mobile:** completeness card first, stats 2×2, then stacked lists.
- Empty states carry actions ("Browse drives").

### /jobs and /jobs/[id]
- Filters: search, status, eligible-only toggle, company, type, sort. State in URL.
- Card: company logo/initial, title, type badge, location, CTC/stipend, deadline countdown, eligibility chip (green "Eligible" / amber "Not eligible"), applied check.
- **Desktop (≥ lg):** left list (~420 px, scrollable, selected highlighted) and right detail panel (sticky header with Apply). Empty detail: "Select a job to view details".
- **Mobile:** list screen with a "Filters" sheet; tapping a card routes to `/jobs/[id]` as a full screen with back button and a sticky bottom Apply bar.
- Detail sections: Overview, About the role, Eligibility (rules with ✓/✗ per rule vs the student's values), Rounds (timeline), Questions preview, Documents.
- Apply flow: `ResponsiveDialog` → choose resume → answer questions → review → confirm → success state with link to application. Idempotency key generated once per dialog open.

### /applications
- **Desktop:** table (Company/Role, Applied, Status badge, Current stage, Next date) with expandable row showing the horizontal stage timeline. **Mobile:** cards with a compact vertical timeline; tap for details sheet.
- Actions: Withdraw (confirm).

### /calendar
- **Desktop:** month grid + agenda side panel. **Mobile:** week strip + agenda list; "Add to calendar" (.ics) per event.

### /notifications
- Tabs New / History, "Mark all as read", refresh. Item click marks read and navigates to `href`.
- Mobile: swipe-to-mark-read is an enhancement, not the only way (button exists).
- Header bell shows unread count from `/notifications/unread-count/`.

### /announcements
- Defaults to the active enrolled cycle (no manual selection); switcher only if more than one cycle. Pinned first. Sanitized HTML body.

### /profile
Sections in order: Identity header, Personal Details, Academic Information, Academic Performance (CGPA, backlogs, 10th, 12th), Semester Records (table → cards on mobile; shows "Updated for Semester N on <date>"), Links, Resumes, Placement Cycles, Additional Information (flag status, read-only), "Request correction" (opens help form pre-filled with the field).
- Editable fields have inline edit; academic fields are read-only with a lock icon and tooltip "Updated by the placement cell".
- Resumes: card with name, created date, primary star (tooltip "Primary resume"), warning icon (tooltip lists issues), kebab menu: Preview, Set primary, Download, Delete.
- **Desktop:** two-column on `xl` (details left, resumes/cycles right) else single column with anchor nav. **Mobile:** accordion sections with sticky section jump chips.

### /offers
Cards with company, role, CTC, respond-by date, status. Accept/Decline via `ResponsiveDialog` with explicit confirmation text. Empty: "No offers yet" with link to Jobs.

### /help
Request form (category, subject, message), FAQ accordion, "My requests" list (when backend supports it).

---

## Admin (phase 4)
- `/admin/dashboard`: KPIs, branch-wise chart, drive funnel.
- `/admin/imports`: step flow Upload → Dry-run preview (valid/invalid counts, error table with row numbers, diff of changed values) → Confirm → History. Desktop-optimized; on mobile the preview is a stacked list and the confirm step shows a warning to prefer desktop.
- `/admin/students`: searchable table, flag drawer.
- `/admin/drives`: list, builder (stepper: basics → eligibility → rounds → questions → publish), applicants tab with shortlist upload.
- `/admin/announcements`: composer with preview.

---

## Global behaviors
- Theme toggle in TopBar (desktop) and "More" sheet (mobile).
- Unified toast system; mutation success messages are specific ("Resume uploaded").
- Skeletons on first load, background refetch indicator on refresh (no blank flashes).
- Session expiry: modal "Session expired. Log in again" preserving the return URL.
- 404/403/500 pages with a clear route back.
- Floating assistant (if added later) must avoid the sticky action bars and BottomNav.

## Sprint 02 · Biodata & Rebrand Sync
- **Brand:** `MUJ ATLANTIC`, `<Logo />` (`src/components/brand/Logo.tsx`), `atlantic_session` cookie.
- **Onboarding (3 steps, data-derived):** (1) Personal (`name` only if missing, `personal_email`, `phone_no`, `whatsapp_no` with "Same as phone", `date_of_birth`, `gender`, collapsed optional Aadhaar/PAN with `autoComplete="off"`); (2) Academic (`degrees` → `programs`, `admission_year`, `graduation_year`, semester-keyed SGPAs); (3) Documents (`CLASS_10`, `CLASS_12`, resume when `capabilities.fileManager` is enabled, otherwise info card "Finish later from your profile").
- **Profile & Resumes:** NULL-only locking (`"Set already. Contact the placement cell to correct."`), `"Nothing new to save"` on empty diffs, read-only official CGPA (`"Awaiting official calculation"` if null), 2-decimal formatting, `Asia/Kolkata` timestamps, no primary/warnings/download on resumes until File Manager launches.

## Sprint 03 · Student Placement & TPO Jobs Screens
- **Student `/jobs` & `/jobs/[id]/apply`:** Jobs list uses `is_application_open` and INR-to-LPA `ctc` formatting (`GET /placements/jobs/`). Clicking through opens `/jobs/[id]/apply` (`GET /placements/jobs/{id}/apply/`), showing `reasons[]` on 403 ineligible without expiring session, or rendering all 12 dynamic field types with `readonly` biodata fields locked.
- **TPO `/admin/jobs`, `/admin/jobs/new`, `/admin/jobs/[id]`:** Create draft/published jobs with INR CTC (displayed as LPA), eligibility criteria, ordered `recruitment_timeline`, and `application_fields` builder; manage lifecycle transitions and draft-only deletion; filter dynamic `{columns, rows}` applicants grid, export CSV/XLSX with `= + - @` formula-injection protection, import CSV/XLSX `reg_nos` client-side with preview, and confirm `reject_remaining` before atomic `PATCH`.
