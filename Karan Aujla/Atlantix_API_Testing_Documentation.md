# Atlantix Backend API Testing & Validation Documentation

> Historical QA reference. For the current 64 operations and field rules use
> [finalDocx.txt](../finalDocx.txt) and the [updated workflows](Atlantix_End_to_End_Test_Scenarios.md).
> The older inventory and verdicts below predate file APIs, adjustable credits,
> the notification feed, staff onboarding and editable contact details.

**System:** Manipal University Jaipur — Placement & Recruitment Portal (`atlan`)  
**Stack:** Django 6.1.4, Django REST Framework 3.18.3, SimpleJWT 5.5.1 + custom `AtlantixJWTAuthentication`, PostgreSQL (unmanaged models), Backblaze B2 (`boto3`).  
**Document Scope:** Complete QA specification covering API inventory, input/output contracts, dynamic JSONB schemas, exhaustive negative/boundary/security test matrices, business rule verification, and frontend integration audit.

> **Verification Basis & Safety Statement:**  
> - **Executed Checks (Read-Only):** `python manage.py check` (`0` issues), `python manage.py check --database default` (`0` issues), `py_compile` across Python modules, PostgreSQL `information_schema` inspection on local `atlanta`, and read-only service calls (`get_tpo_dashboard({})`, `generate_report({})`, `get_all_jobs()`, `get_degrees()`, `get_programs()`, mocked `calculate_cgpa()` unit checks).  
> - **Code-Derived Expectations:** All mutating endpoint responses, concurrency locks, and error-branch test cases are derived directly from inspecting `views.py`, `services.py`, `Auth.py`, `models.py`, `urls.py`, and `utils/*.py`. No destructive tests were run against `NEON_DATABASE_URL` (`DB_ENV=production`).

---

## Testing Order & Coverage Summary

### Recommended Testing Execution Order
1. **Health & System Baseline:** Run `python manage.py check` and verify `revoked_access_tokens`, `profile_correction_requests`, `notifications`, and `email_otps.otp` (`VARCHAR(64)`) exist in PostgreSQL.
2. **Accounts & Auth (`accounts`):** `signup/` -> `login/` (first-login challenge) -> `change-password/` (challenge mode) -> `login/` (normal) -> `change-password/` (authenticated) -> `resetpw/` -> `validateotp/` -> `newpw/` -> `logout/` + revoked-JWT rejection across all apps.
3. **Biodata & Lookups (`biodata`):** `degrees/` -> `programs/` -> `personal/` (`GET`/`POST`) -> `academic/` (`GET`/`POST` + CGPA + verification reset) -> `qualifications/` (`GET`/`POST`/`DELETE`) -> `resumes/` (`GET`/`POST`/`DELETE`) -> `correction-requests/` (`GET`/`POST`).
4. **TPO Job Lifecycle & Student Placements (`tpo` + `placements`):** `tpo/jobs/create/` (DRAFT) -> `tpo/jobs/{id}/manage/` (`GET`/`PATCH`/`DELETE` + `PUBLISHED`) -> `placement/jobs/` -> `placement/jobs/{id}/apply/` (`GET`+`POST`) -> `placement/applications/` -> `placement/applications/{id}/` (`GET`/`PATCH` EDIT & WITHDRAW).
5. **Recruitment Rounds, Additional Updates & Placements (`tpo` + `placements`):** `tpo/jobs/{id}/applicants/` (`GET`/`PATCH` SHORTLISTED, REJECTED, SELECTED, OFFER_DECLINED) -> `tpo/jobs/{id}/updates/` (`POST`) -> `placement/applications/{id}/updates/` (`GET`/`POST`) -> `tpo/jobs/{id}/placements/` (`POST`/`GET`) -> `placement/my-placements/` -> dream-package eligibility checks.
6. **Profile Corrections, Dashboards, Reports & Announcements (`tpo` + `dash`):** `tpo/correction-requests/` -> `tpo/students/{reg_no}/profile/` (`GET`/`PATCH`) -> `dash/student/` -> `dash/tpo/` -> `tpo/reports/` -> `tpo/announcements/`.

### Coverage Summary

| Category | Implemented Endpoints | HTTP Operations | Unimplemented / Deferred | Documented Test Cases |
| :--- | :---: | :---: | :---: | :---: |
| **Accounts** (`/api/accounts/`) | 7 | 7 | 0 | 49 |
| **Biodata** (`/api/biodata/`) | 7 | 14 | 0 | 56 |
| **Placements** (`/api/placement/`) | 6 | 9 | 0 | 47 |
| **TPO Admin** (`/api/tpo/`) | 10 | 15 | 0 | 65 |
| **Dashboards** (`/api/dash/`) | 2 | 2 | 0 | 16 |
| **File Management (HTTP)** | 0 | 0 | 4 helper ops (`utils/filemanager.py`) | 4 boundary checks |
| **Notifications (Student Read)** | 0 | 0 | 1 planned feed + recipient matching | 3 boundary checks |
| **Other / Admin** | 1 (`/admin/`) | Django Admin | OpenAPI/Swagger removed | — |
| **Total** | **32 API (+Admin)** | **47 API Ops** | **2 deferred areas** | **240 cases** |

---

## 1. Complete API Inventory

### 1.1 Standard Headers & Auth Rules
- **JSON Request Headers:** `Content-Type: application/json`, `Accept: application/json`
- **Protected Request Header:** `Authorization: Bearer <access_token>` (`AtlantixJWTAuthentication`)
- **Authentication Modes:**
  - `Public`: `authentication_classes = []`, `permission_classes = [AllowAny]`
  - `Challenge or JWT`: `AtlantixJWTAuthentication`, `AllowAny` (`ChangePassword`)
  - `Student`: `AtlantixJWTAuthentication`, `IsAuthenticated`, plus `role == "student"`, 10-digit active `Students` check
  - `TPO Admin`: `AtlantixJWTAuthentication`, `IsAuthenticated`, plus `role == "tpo"` and `Tpo(tpo_id=..., role__iexact="TPO Admin")`

### 1.2 Accounts (`/api/accounts/`)

| # | API Name & Purpose | Endpoint URL | Method | Auth | Permitted Roles | Params | Content-Type |
| :---: | :--- | :--- | :---: | :--- | :--- | :--- | :--- |
| A1 | **Student Signup** — Register student & email temporary password | `/api/accounts/signup/` | `POST` | Public | Any | None | `application/json` |
| A2 | **Unified Login** — Authenticate student or TPO; issue challenge or JWT | `/api/accounts/login/` | `POST` | Public | Student, TPO | None | `application/json` |
| A3 | **Request Password Reset OTP** — Generate & email 7-digit OTP | `/api/accounts/resetpw/` | `POST` | Public | Student | None | `application/json` |
| A4 | **Validate OTP** — Non-destructive OTP preview check | `/api/accounts/validateotp/` | `POST` | Public | Student | None | `application/json` |
| A5 | **Reset Password via OTP** — Verify/consume OTP & update password | `/api/accounts/newpw/` | `POST` | Public | Student | None | `application/json` |
| A6 | **Change Password** — First-login challenge OR authenticated password change | `/api/accounts/change-password/` | `POST` | Challenge or JWT | Student (both), TPO (JWT) | None | `application/json` |
| A7 | **Logout** — Revoke current JWT `jti` in `revoked_access_tokens` | `/api/accounts/logout/` | `POST` | JWT | Student, TPO | None | `application/json` |

### 1.3 Biodata (`/api/biodata/`)

| # | API Name & Purpose | Endpoint URL | Method | Auth | Permitted Roles | Params | Content-Type |
| :---: | :--- | :--- | :---: | :--- | :--- | :--- | :--- |
| B1 | **Read Personal Details** — Fetch student identity + masked personal info | `/api/biodata/personal/` | `GET` | JWT | Student | None | `application/json` |
| B2 | **Save Personal Details** — Fill currently `NULL` personal fields | `/api/biodata/personal/` | `POST` | JWT | Student | None | `application/json` |
| B3 | **Read Academic Details** — Fetch academic record, CGPA, verification & SGPAs | `/api/biodata/academic/` | `GET` | JWT | Student | None | `application/json` |
| B4 | **Save Academic Details** — Fill `NULL` academic fields & new SGPAs | `/api/biodata/academic/` | `POST` | JWT | Student | None | `application/json` |
| B5 | **List Qualifications** — List student qualifications + document metadata | `/api/biodata/qualifications/` | `GET` | JWT | Student | None | `application/json` |
| B6 | **Create/Fill Qualification** — Create qualification or fill `NULL` fields/files | `/api/biodata/qualifications/` | `POST` | JWT | Student | None | `application/json` |
| B7 | **Delete Qualification** — Delete unverified qualification & doc links | `/api/biodata/qualifications/` | `DELETE` | JWT | Student | Query: `qualification_id` | `application/json` |
| B8 | **Get Degrees** — List master degree records | `/api/biodata/degrees/` | `GET` | JWT | Student | None | `application/json` |
| B9 | **Get Programs** — List active programs (optional degree filter) | `/api/biodata/programs/` | `GET` | JWT | Student | Query: `degree_id` (opt) | `application/json` |
| B10 | **List Resumes** — List owned resume file links | `/api/biodata/resumes/` | `GET` | JWT | Student | None | `application/json` |
| B11 | **Save Resumes** — Link owned `file_ids` as student resumes | `/api/biodata/resumes/` | `POST` | JWT | Student | None | `application/json` |
| B12 | **Delete Resume** — Unlink owned resume `file_id` | `/api/biodata/resumes/` | `DELETE` | JWT | Student | Query: `file_id` | `application/json` |
| B13 | **List Correction Requests** — Student views own correction requests | `/api/biodata/correction-requests/` | `GET` | JWT | Student | Query: `status`, `request_id`, `limit`, `offset` | `application/json` |
| B14 | **Create Correction Request** — Submit reason + proposed `changes` | `/api/biodata/correction-requests/` | `POST` | JWT | Student | None | `application/json` |

### 1.4 Placements (`/api/placement/`)

| # | API Name & Purpose | Endpoint URL | Method | Auth | Permitted Roles | Params | Content-Type |
| :---: | :--- | :--- | :---: | :--- | :--- | :--- | :--- |
| P1 | **List Visible Jobs** — List `PUBLISHED`/`CLOSED`/`COMPLETED` jobs | `/api/placement/jobs/` | `GET` | JWT | Student | None | `application/json` |
| P2 | **Load Application Form** — Check eligibility & return prefilled form | `/api/placement/jobs/{job_id}/apply/` | `GET` | JWT | Student | Path: `job_id` (int) | `application/json` |
| P3 | **Submit Application** — Recheck eligibility & create `APPLIED` record | `/api/placement/jobs/{job_id}/apply/` | `POST` | JWT | Student | Path: `job_id` (int) | `application/json` |
| P4 | **List My Applications** — List owned applications & action flags | `/api/placement/applications/` | `GET` | JWT | Student | None | `application/json` |
| P5 | **Get Application Details** — Full answers, timeline & status history | `/api/placement/applications/{job_id}/` | `GET` | JWT | Student | Path: `job_id` (int) | `application/json` |
| P6 | **Edit or Withdraw Application** — `EDIT` within window or `WITHDRAW` | `/api/placement/applications/{job_id}/` | `PATCH` | JWT | Student | Path: `job_id` (int) | `application/json` |
| P7 | **Get Pending Info Updates** — Load uncompleted TPO update requests | `/api/placement/applications/{job_id}/updates/` | `GET` | JWT | Student | Path: `job_id` (int) | `application/json` |
| P8 | **Submit Info Update** — Merge answers for one `update_id` | `/api/placement/applications/{job_id}/updates/` | `POST` | JWT | Student | Path: `job_id` (int) | `application/json` |
| P9 | **Get Confirmed Placements** — List confirmed offers & highest CTC | `/api/placement/my-placements/` | `GET` | JWT | Student | None | `application/json` |

### 1.5 TPO Admin (`/api/tpo/`)

| # | API Name & Purpose | Endpoint URL | Method | Auth | Permitted Roles | Params | Content-Type |
| :---: | :--- | :--- | :---: | :--- | :--- | :--- | :--- |
| T1 | **Create Job Posting** — Create `DRAFT` or `PUBLISHED` job | `/api/tpo/jobs/create/` | `POST` | JWT | TPO Admin | None | `application/json` |
| T2 | **List All TPO Jobs** — Summary list across all statuses | `/api/tpo/jobs/` | `GET` | JWT | TPO Admin | None | `application/json` |
| T3 | **Get Full Job Details** — All concrete `JobPostings` fields + `edit_window_open` | `/api/tpo/jobs/{job_id}/manage/` | `GET` | JWT | TPO Admin | Path: `job_id` (int) | `application/json` |
| T4 | **Manage / Transition Job** — Edit config, lifecycle state & edit window | `/api/tpo/jobs/{job_id}/manage/` | `PATCH` | JWT | TPO Admin | Path: `job_id` (int) | `application/json` |
| T5 | **Delete Draft Job** — Delete `DRAFT` job with 0 applications | `/api/tpo/jobs/{job_id}/manage/` | `DELETE` | JWT | TPO Admin | Path: `job_id` (int) | `application/json` |
| T6 | **List Job Applicants** — Spreadsheet-ready dynamic columns & rows | `/api/tpo/jobs/{job_id}/applicants/` | `GET` | JWT | TPO Admin | Path: `job_id`; Query: `reg_no`, `round_id`, `status` | `application/json` |
| T7 | **Update Applicants Stage / Decline** — Bulk shortlist, reject, select, or decline | `/api/tpo/jobs/{job_id}/applicants/` | `PATCH` | JWT | TPO Admin | Path: `job_id` (int) | `application/json` |
| T8 | **Create Job Update** — Request additional application fields | `/api/tpo/jobs/{job_id}/updates/` | `POST` | JWT | TPO Admin | Path: `job_id` (int) | `application/json` |
| T9 | **Get Placement Results** — List confirmed `StudentPlacements` for job | `/api/tpo/jobs/{job_id}/placements/` | `GET` | JWT | TPO Admin | Path: `job_id` (int) | `application/json` |
| T10 | **Confirm Placements** — Bulk insert `StudentPlacements` & mark `PLACED` | `/api/tpo/jobs/{job_id}/placements/` | `POST` | JWT | TPO Admin | Path: `job_id` (int) | `application/json` |
| T11 | **Generate Placement Report** — Cohort report with stats, grouping & columns | `/api/tpo/reports/` | `POST` | JWT | TPO Admin | None | `application/json` |
| T12 | **Create Announcement** — Persist manual `ANNOUNCEMENT` row | `/api/tpo/announcements/` | `POST` | JWT | TPO Admin | None | `application/json` |
| T13 | **List Correction Requests (TPO)** — Filter across all students | `/api/tpo/correction-requests/` | `GET` | JWT | TPO Admin | Query: `reg_no`, `status`, `request_id`, `limit`, `offset` | `application/json` |
| T14 | **Read Student Profile (TPO)** — Personal, academic & qualification snapshot | `/api/tpo/students/{reg_no}/profile/` | `GET` | JWT | TPO Admin | Path: `reg_no` (str) | `application/json` |
| T15 | **Modify / Verify / Resolve Profile** — Apply edits, verify CGPA, resolve/reject | `/api/tpo/students/{reg_no}/profile/` | `PATCH` | JWT | TPO Admin | Path: `reg_no` (str) | `application/json` |

### 1.6 Dashboards (`/api/dash/`)

| # | API Name & Purpose | Endpoint URL | Method | Auth | Permitted Roles | Params | Content-Type |
| :---: | :--- | :--- | :---: | :--- | :--- | :--- | :--- |
| D1 | **TPO Dashboard** — Cohort KPIs, packages, dept breakdown & recent activity | `/api/dash/tpo/` | `GET` | JWT | TPO Admin | Query: `batch`, `degree_id`, `program_id`, `from_date`, `to_date` | `application/json` |
| D2 | **Student Dashboard** — Student overview, completion, deadlines & actions | `/api/dash/student/` | `GET` | JWT | Student | None | `application/json` |

### 1.7 Unimplemented / Deferred & Other Supporting APIs

| Area | Current Codebase Status | Details |
| :--- | :--- | :--- |
| **File Management (HTTP)** | **Unimplemented HTTP Routes** | `utils/filemanager.py` defines `upload_file`, `view_file`, `delete_file`, `list_files` (PDF-only, `%PDF-` magic check, max 5 MiB = `5242880` bytes, 300s B2 presigned URL) and `biodata/services.py` defines `upload_resumes`, `remove_resume_with_file`, but no views/URLs are registered. |
| **Notifications (Student Read)** | **Unimplemented HTTP Routes** | `utils/notifications.py` (`send_notification`) writes `NOTIFICATION` and `ANNOUNCEMENT` rows to `notifications`, but no student `GET` endpoint exists and `recipients` matching is unimplemented. `StudentDashboard["announcements"]` returns `[]`. |
| **Other Supporting Routes** | **Django Admin Only** | `/admin/` (`admin.site.urls`). OpenAPI/Swagger (`api/schema/`, `swagger/`, `redoc/`) has been intentionally removed. |

---

## 2 & 3. Accounts APIs — Input/Output & Test Cases

### A1. `POST /api/accounts/signup/`
- **Input:** `email` (string, required, trimmed/lowercased, `<=254` chars, regex `[a-zA-Z]+\.(24[0-9]{8})@muj\.manipal\.edu`).
- **Example Request:** `{"email": "sample.2427030001@muj.manipal.edu"}`
- **Expected Response (`200`):** `{"message": "Password sent successfully"}`
- **Status Codes:** `200`, `400` (non-object JSON, invalid email, `master_directory` email mismatch), `409` (`Already registered`), `503` (`Unable to send email. Please try again.`).
- **DB Changes:** Inserts `Students` (`last_login=NULL`, `is_active=True`, PBKDF2 hash of 16-char random password) + `StudentAcademics` (preloaded `program_id`, `admission_year` if unique active `REGULAR` match in `master_directory` & `programs`). Rolls back completely on `503`.

| Test ID | Scenario | Request Input | Expected HTTP Status | Expected Response | Expected Database Result |
| :--- | :--- | :--- | :---: | :--- | :--- |
| ACC-01 | Valid signup with `master_directory` match | `{"email": "sample.2427030001@muj.manipal.edu"}` | 200 | `{"message": "Password sent successfully"}` | `students` + `student_academics` created with preloaded name/program/year; `last_login` is `NULL`. |
| ACC-02 | Valid signup without `master_directory` row | `{"email": "unlisted.2499999999@muj.manipal.edu"}` | 200 | `{"message": "Password sent successfully"}` | `students` created (`name=NULL`); `student_academics` created (`program_id=NULL`, `admission_year=NULL`). |
| ACC-03 | Missing `email` key | `{}` | 400 | `{"email": "Valid email is required"}` | No DB write. |
| ACC-04 | Non-JSON-object body (list) | `["sample.2427030001@muj.manipal.edu"]` | 400 | `["Expected a JSON object"]` | No DB write. |
| ACC-05 | Non-MUJ / TPO email domain | `{"email": "user@jaipur.manipal.edu"}` | 400 | `{"email": "Invalid university email"}` | No DB write. |
| ACC-06 | `reg_no` not starting with `24` | `{"email": "sample.2327030001@muj.manipal.edu"}` | 400 | `{"email": "Invalid university email"}` | No DB write. |
| ACC-07 | Duplicate `reg_no` or `email` (case-insensitive) | `{"email": "SAMPLE.2427030001@MUJ.MANIPAL.EDU"}` | 409 | `{"detail": "Already registered"}` | No duplicate row created. |
| ACC-08 | `email` conflicts with `master_directory.email` for same `reg_no` | `{"email": "other.2427030001@muj.manipal.edu"}` | 400 | `{"email": "Email does not match the master directory"}` | No DB write. |
| ACC-09 | SMTP failure during signup | Valid email while SMTP fails | 503 | `{"detail": "Unable to send email. Please try again."}` | Transaction rolled back; no `students` or `student_academics` row persisted. |

### A2. `POST /api/accounts/login/`
- **Input:** `email` (string, required, `<=254`), `password` (string, required, `1..256` chars).
- **Example Request:** `{"email": "sample.2427030001@muj.manipal.edu", "password": "ExamplePassword123"}`
- **Expected Response (`200` — First Login Student):** `{"first_login": true, "password_change_required": true, "password_change_token": "<signed>", "expires_in": 600}`
- **Expected Response (`200` — Normal Student/TPO):** `{"token": "<jwt>", "first_login": false, "password_change_required": false, "role": "student"}` (`"tpo"` for `@jaipur.manipal.edu`).
- **Status Codes:** `200`, `400` (malformed body / invalid email / invalid password type or length), `401` (`{"message": "Invalid credentials"}`).
- **DB Changes:** Upgrades legacy plaintext password to Django hash on match; updates `Students.last_login` on normal student login (remains `NULL` on first-login challenge).

| Test ID | Scenario | Request Input | Expected HTTP Status | Expected Response | Expected Database Result |
| :--- | :--- | :--- | :---: | :--- | :--- |
| ACC-10 | Student first login (`last_login` is `NULL`) | Valid student email + temp password | 200 | `first_login: true`, `password_change_required: true`, `password_change_token`, `expires_in: 600` | `last_login` remains `NULL`. |
| ACC-11 | Normal student login (`last_login` non-null) | Valid student email + permanent password | 200 | `token`, `first_login: false`, `password_change_required: false`, `role: "student"` | `students.last_login` updated to `now`. |
| ACC-12 | Valid TPO login (`@jaipur.manipal.edu`) | Valid TPO email + password | 200 | `token`, `first_login: false`, `password_change_required: false`, `role: "tpo"` | No change to `tpo` (unless plaintext upgrade). |
| ACC-13 | Wrong password | Valid email + wrong password | 401 | `{"message": "Invalid credentials"}` | `last_login` unchanged. |
| ACC-14 | Inactive student (`is_active=False`) | Inactive student email + right password | 401 | `{"message": "Invalid credentials"}` | No login permitted. |
| ACC-15 | Unsupported email domain | `{"email": "user@gmail.com", "password": "Password123"}` | 401 | `{"message": "Invalid credentials"}` | No DB write. |
| ACC-16 | Empty / non-string / >256-char password | `{"email": "sample.2427030001@muj.manipal.edu", "password": ""}` | 400 | `{"password": "Password is required or invalid"}` | No DB write. |

### A3. `POST /api/accounts/resetpw/`
- **Input:** `email` (string, required, `<=254`).
- **Expected Response (`200`):** `{"message": "If the account exists, an OTP will be sent."}`
- **Status Codes:** `200`, `400` (missing/non-string/overlong email).
- **DB Changes:** Creates/updates `EmailOtps` (`otp` = 64-char SHA-256 HMAC, `attempts=0`, `created_at=now`) unless unknown/inactive student, non-student pattern, within 60s cooldown, or mail fails (rolls back on mail failure).

| Test ID | Scenario | Request Input | Expected HTTP Status | Expected Response | Expected Database Result |
| :--- | :--- | :--- | :---: | :--- | :--- |
| ACC-17 | Valid active student email | `{"email": "sample.2427030001@muj.manipal.edu"}` | 200 | `{"message": "If the account exists, an OTP will be sent."}` | `email_otps` row upserted with 64-char HMAC, `attempts=0`. |
| ACC-18 | Valid-shaped unknown student email (anti-enumeration) | `{"email": "nobody.2499999999@muj.manipal.edu"}` | 200 | `{"message": "If the account exists, an OTP will be sent."}` | No `email_otps` row inserted. |
| ACC-19 | Resend within 60s cooldown | Repeat ACC-17 within 60s | 200 | Generic 200 message | Existing `email_otps` row & `created_at` untouched. |
| ACC-20 | Missing or null `email` | `{"email": null}` | 400 | `{"email": "Valid email is required"}` | No DB write. |
| ACC-21 | SMTP fails on OTP send | Valid student while mail fails | 200 | Generic 200 message (stealth rollback) | `email_otps` upsert rolled back. |

### A4. `POST /api/accounts/validateotp/`
- **Input:** `email` (string, required), `otp` (7-digit string or int, required).
- **Expected Response (`200`):** `{"message": "OTP validated successfully"}`
- **Status Codes:** `200`, `400` (`{"message": "Invalid or expired OTP"}` or email validation error).
- **DB Changes:** On mismatch, increments `EmailOtps.attempts` (`attempts += 1`) and commits; on expiry (`>= 5 min`), deletes `EmailOtps` row; on success, leaves `EmailOtps` row intact.

| Test ID | Scenario | Request Input | Expected HTTP Status | Expected Response | Expected Database Result |
| :--- | :--- | :--- | :---: | :--- | :--- |
| ACC-22 | Valid non-expired OTP | `{"email": "sample.2427030001@muj.manipal.edu", "otp": "<valid_7_digits>"}` | 200 | `{"message": "OTP validated successfully"}` | `email_otps` row preserved (`attempts` unchanged). |
| ACC-23 | Wrong OTP (`attempts < 5`) | `{"email": "...", "otp": "0000000"}` | 400 | `{"message": "Invalid or expired OTP"}` | `email_otps.attempts` incremented by 1. |
| ACC-24 | Boolean passed as `otp` (`true`) | `{"email": "...", "otp": true}` | 400 | `{"message": "Invalid or expired OTP"}` | `attempts` incremented by 1. |
| ACC-25 | 5th+ attempt (lockout reached) | Correct OTP after 5 failed attempts | 400 | `{"message": "Invalid or expired OTP"}` | Rejected while `attempts >= 5`. |
| ACC-26 | Expired OTP (`>= 5` minutes old) | Correct OTP after 5m01s | 400 | `{"message": "Invalid or expired OTP"}` | Expired `email_otps` row deleted. |

### A5. `POST /api/accounts/newpw/`
- **Input:** `email` (string, req), `otp` (7-digit, req), `new_password` (string `8..128` chars, req, must pass Django validators and differ from old password).
- **Expected Response (`200`):** `{"message": "Password changed successfully"}`
- **Status Codes:** `200`, `400` (`Invalid or expired OTP` or `new_password` validation errors).
- **DB Changes:** Updates `Students.password` hash, sets `last_login` if previously `NULL`, deletes `EmailOtps` row.

| Test ID | Scenario | Request Input | Expected HTTP Status | Expected Response | Expected Database Result |
| :--- | :--- | :--- | :---: | :--- | :--- |
| ACC-27 | Valid OTP & strong new password | `{"email": "...", "otp": "<valid>", "new_password": "NewStrongPass!2027"}` | 200 | `{"message": "Password changed successfully"}` | Password hashed, `email_otps` row deleted; `last_login` set if null. |
| ACC-28 | Replay same OTP after reset | Repeat ACC-27 | 400 | `{"message": "Invalid or expired OTP"}` | No password change. |
| ACC-29 | Short/weak/common `new_password` | `{"email": "...", "otp": "<valid>", "new_password": "password"}` | 400 | `{"new_password": [...]}` | `email_otps` **not** consumed (rolled back). |
| ACC-30 | Same as current password | `{"email": "...", "otp": "<valid>", "new_password": "<current_pw>"}` | 400 | `{"new_password": "Choose a different password"}` | No change. |

### A6. `POST /api/accounts/change-password/`
- **Mode A (Challenge):** `password_change_token` (string `1..4096`, req) + `new_password` (`8..128`, req). No `Authorization` header.
- **Mode B (Authenticated):** `Authorization: Bearer <token>` + `current_password` (string `1..256`, req) + `new_password` (`8..128`, req).
- **Expected Response (`200`):** `{"message": "Password changed successfully", "token": "<jwt>", "first_login": false, "password_change_required": false, "role": "student"|"tpo"}`
- **Status Codes:** `200`, `400`, `401`.
- **DB Changes:** Updates `password` hash (and `last_login` + deletes pending `EmailOtps` for students).

| Test ID | Scenario | Request Input | Expected HTTP Status | Expected Response | Expected Database Result |
| :--- | :--- | :--- | :---: | :--- | :--- |
| ACC-31 | Mode A valid first-login change | No auth header + `{"password_change_token": "<valid>", "new_password": "StrongPass!2027"}` | 200 | `token`, `role: "student"`, `first_login: false` | `password` hashed, `last_login` set, pending OTPs deleted. |
| ACC-32 | Both `Authorization` and `password_change_token` sent | Bearer JWT + `{"password_change_token": "...", "new_password": "..."}` | 400 | `["Send either the password-change token or an access token, not both"]` | No change. |
| ACC-33 | Neither token sent | No auth header + `{"current_password": "...", "new_password": "..."}` | 401 | `{"detail": "Access token or password-change token is required"}` | No change. |
| ACC-34 | Expired or tampered challenge token | `{"password_change_token": "tampered", "new_password": "StrongPass!2027"}` | 401 | `{"detail": "Invalid or expired password-change token"}` | No change. |
| ACC-35 | Mode B valid student/TPO change | Bearer JWT + `{"current_password": "<cur>", "new_password": "<new>"}` | 200 | New `token` issued | `password` updated; old tokens fail `password_stamp` check. |
| ACC-36 | Mode B wrong `current_password` | Bearer JWT + `{"current_password": "wrong", "new_password": "<new>"}` | 401 | `{"detail": "Current password is incorrect"}` | Password unchanged. |
| ACC-37 | Mode B with revoked JWT | Logged-out Bearer JWT | 401 | `{"detail": "Token is no longer valid", ...}` | Rejected at auth layer. |

### A7. `POST /api/accounts/logout/`
- **Input:** None (`Authorization: Bearer <access_token>` required).
- **Expected Response (`200`):** `{"message": "Logged out successfully"}`
- **Status Codes:** `200`, `401`.
- **DB Changes:** Deletes expired rows in `revoked_access_tokens` and inserts `(jti, exp + leeway)`.

| Test ID | Scenario | Request Input | Expected HTTP Status | Expected Response | Expected Database Result |
| :--- | :--- | :--- | :---: | :--- | :--- |
| ACC-38 | Valid student or TPO logout | Valid Bearer JWT, empty body | 200 | `{"message": "Logged out successfully"}` | `revoked_access_tokens` has token `jti`. |
| ACC-39 | Reuse revoked token on logout | Same Bearer JWT | 401 | Token invalid (`401`) | `revoked_access_tokens` unchanged. |
| ACC-40 | Missing `Authorization` header | No header | 401 | Authentication credentials not provided (`401`) | No DB write. |
| ACC-41 | Malformed Bearer token | `Authorization: Bearer abc.def` | 401 | Invalid token (`401`) | No DB write. |

---

## 2 & 3 (cont.). Biodata APIs — Input/Output & Test Cases

*(All endpoints below require `Authorization: Bearer <student_token>`. TPO tokens receive `403 PermissionDenied`.)*

### B1 & B2. `GET` / `POST /api/biodata/personal/`
- **`GET` Output (`200`):** `reg_no`, `name`, `email`, `personal_email`, `phone_no`, `whatsapp_no`, `date_of_birth`, `gender`, `aadhaar_no` (masked `********1234` or `null`), `pan_no` (masked `******123X` or `null`).
- **`POST` Input (all optional, fill-once when `NULL`):**
  - `name` (str `1..150`, trimmed -> updates `Students.name`)
  - `personal_email` (valid email, `<=254`)
  - `phone_no`, `whatsapp_no` (regex `[6-9][0-9]{9}`, exact 10 digits)
  - `date_of_birth` (`YYYY-MM-DD`, valid date `<= today`)
  - `gender` (str `1..20`, trimmed)
  - `aadhaar_no` (regex `[2-9][0-9]{11}` — **Warning: see BUG-001 on local DB**)
  - `pan_no` (regex `[A-Z]{5}[0-9]{4}[A-Z]` — **Warning: see BUG-001 on local DB**)
- **`POST` Output (`200`):** `{"message": "Personal details saved", "updated_fields": [...]}`

| Test ID | Scenario | Request Input | Expected HTTP Status | Expected Response | Expected Database Result |
| :--- | :--- | :--- | :---: | :--- | :--- |
| BIO-01 | `GET` when `student_personal` missing | GET with student JWT | 200 | `reg_no`, `name`, `email` + 7 `null` fields | No `student_personal` row created. |
| BIO-02 | `POST` fills `NULL` fields | `{"personal_email": "p@example.com", "phone_no": "9876543210", "date_of_birth": "2005-05-10"}` | 200 | `updated_fields: ["personal_email", "phone_no", "date_of_birth"]` | `student_personal` row inserted/updated. |
| BIO-03 | Attempt to overwrite populated field | `{"phone_no": "9111111111"}` (when non-null) | 200 | `updated_fields: []` | `phone_no` unchanged (`"9876543210"`). |
| BIO-04 | Invalid value sent for already-populated field | `{"phone_no": "invalid"}` (when non-null) | 200 | `updated_fields: []` | Ignored before validation (`fill_null_fields`). |
| BIO-05 | Invalid `phone_no` (starts with `5`) on `NULL` field | `{"phone_no": "5876543210"}` | 400 | `{"phone_no": "Invalid format"}` | Rolled back; no partial write. |
| BIO-06 | Future `date_of_birth` on `NULL` field | `{"date_of_birth": "2099-01-01"}` | 400 | `{"date_of_birth": "Date cannot be in the future"}` | Rolled back. |
| BIO-07 | Blank string for `gender` | `{"gender": "   "}` | 400 | `{"gender": "Invalid length"}` | Rolled back. |
| BIO-08 | `TPO` token calls `GET /api/biodata/personal/` | Bearer `tpo_token` | 403 | `{"detail": "Student access only"}` | Denied. |

### B3 & B4. `GET` / `POST /api/biodata/academic/`
- **`GET` Output (`200`):** `program_id`, `admission_year`, `graduation_year`, `cgpa`, `active_backlogs`, `total_backlogs`, `lateral_entry`, `education_gap_years`, `profile_verified` (`0` or `1`), `verified_at`, `degree_id`, `degree_code`, `degree_name`, `specialization`, `mode`, `reg_no`, `semester_results` (`[{"semester": 1, "sgpa": "9.33"}]`).
- **`POST` Input (fill-once when `NULL`):** `program_id` (active program int), `admission_year` (`1900..2100`), `graduation_year` (`1900..2100`, `>= admission_year`), `lateral_entry` (strict bool), `education_gap_years` (`0..32767`), `semester_results` (array of `{"semester": 1..32767, "sgpa": 0..10 <=2 decimals}`).
- **`POST` Output (`200`):** `{"message": "Academic details saved", "updated_fields": [...], "inserted_semesters": [...]}`.

| Test ID | Scenario | Request Input | Expected HTTP Status | Expected Response | Expected Database Result |
| :--- | :--- | :--- | :---: | :--- | :--- |
| BIO-09 | `GET` academics | GET with student JWT | 200 | Full academic object + `semester_results` array | Read-only. |
| BIO-10 | Fill `NULL` fields + Sem 1 & 2 SGPAs | `{"graduation_year": 2028, "semester_results": [{"semester": 1, "sgpa": 9.0}, {"semester": 2, "sgpa": 8.5}]}` | 200 | `updated_fields: ["graduation_year"]`, `inserted_semesters: [1, 2]` | SGPAs inserted; `cgpa` updated to `"8.75"`; `profile_verified=0`, `verified_at=NULL`. |
| BIO-11 | Attempt to overwrite `lateral_entry=false` or `cgpa` | `{"lateral_entry": true, "cgpa": 10.0, "profile_verified": 1}` | 200 | `updated_fields: []`, `inserted_semesters: []` | `0`/`false` remain locked; `cgpa` & `profile_verified` ignored. |
| BIO-12 | Send `0` or `1` as `lateral_entry` when `NULL` | `{"lateral_entry": 0}` | 400 | `{"lateral_entry": "Must be true or false"}` | Rolled back. |
| BIO-13 | `graduation_year < admission_year` | `{"admission_year": 2024, "graduation_year": 2023}` | 400 | `{"graduation_year": "Invalid graduation year"}` | Rolled back. |
| BIO-14 | SGPA with 3 decimal places (`9.123`) | `{"semester_results": [{"semester": 1, "sgpa": "9.123"}]}` | 400 | `{"sgpa": "Maximum two decimal places allowed"}` | Rolled back. |
| BIO-15 | Semester 6 SGPA (unconfigured weight) | `{"semester_results": [{"semester": 6, "sgpa": 9.0}]}` | 400 | `{"semester_results": "Credit weight not configured for semester 6"}` | Rolled back (BUG-003). |
| BIO-16 | Adding new SGPA on verified profile | `{"semester_results": [{"semester": 3, "sgpa": 9.2}]}` (when `profile_verified=1`) | 200 | `inserted_semesters: [3]` | `cgpa` recalculated; `profile_verified` reset to `0`, `verified_at=NULL`. |

### B5, B6 & B7. `GET` / `POST` / `DELETE /api/biodata/qualifications/`
- **Allowed `qualification_type`:** `CLASS_10`, `CLASS_12`, `DIPLOMA`, `UG`, `PG`, `PHD`, `OTHER`.
- **`POST` Input:** Create (omit `qualification_id`, require `qualification_type` + non-empty owned `file_ids`) OR Update (provide `qualification_id`, fills `NULL` scalars + links `file_ids` if `verified==0`; returns no-op if `verified==1`).
- **`DELETE` Query Param:** `qualification_id` (int `>=1`).

| Test ID | Scenario | Request Input | Expected HTTP Status | Expected Response | Expected Database Result |
| :--- | :--- | :--- | :---: | :--- | :--- |
| BIO-17 | `GET` qualifications | GET with student JWT | 200 | Raw array sorted by `passing_year` asc, `qualification_id` | Read-only. |
| BIO-18 | Create `CLASS_10` without `file_ids` | `{"qualification_type": "CLASS_10", "percentage": 92}` | 400 | `{"file_ids": "Supporting document required"}` | No DB write. |
| BIO-19 | Create `CLASS_12` with owned `file_ids` | `{"qualification_type": "CLASS_12", "passing_year": 2024, "percentage": 93.5, "file_ids": [{{file_id}}]}` | 200 | `{"message": "Qualification saved", "qualification_id": ..., ...}` | `student_qualifications` + `qualification_documents` created. |
| BIO-20 | Duplicate `CLASS_12` | Repeat BIO-19 | 400 | `{"qualification_type": "Qualification already exists"}` | Blocked. |
| BIO-21 | `cgpa > cgpa_scale` | `{"qualification_type": "UG", "cgpa": 10.5, "cgpa_scale": 10, "file_ids": [{{file_id}}]}` | 400 | `{"cgpa": "CGPA exceeds its maximum scale"}` | Rolled back. |
| BIO-22 | Update verified qualification (`verified == 1`) | `{"qualification_id": {{verified_qid}}, "institution_name": "New"}` | 200 | `{"message": "Qualification already verified", ..., "updated_fields": []}` | Unchanged. |
| BIO-23 | `DELETE` unverified qualification | `DELETE ?qualification_id={{qid}}` (`verified==0`) | 200 | `{"message": "Qualification deleted", "qualification_id": ...}` | `QualificationDocuments` + `StudentQualifications` deleted; `Files` row retained. |
| BIO-24 | `DELETE` verified qualification | `DELETE ?qualification_id={{verified_qid}}` (`verified==1`) | 403 | `{"detail": "Verified qualification cannot be deleted"}` | Preserved. |

### B8 & B9. `GET /api/biodata/degrees/` & `GET /api/biodata/programs/`
| Test ID | Scenario | Request Input | Expected HTTP Status | Expected Response | Expected Database Result |
| :--- | :--- | :--- | :---: | :--- | :--- |
| BIO-25 | List all degrees | `GET /api/biodata/degrees/` | 200 | Raw JSON array (`degree_id`, `degree_code`, `degree_name`, `level`) | Read-only (verified: 28 rows). |
| BIO-26 | List all active programs | `GET /api/biodata/programs/` | 200 | Raw JSON array including `course_name` | Read-only (verified: 102 rows). |
| BIO-27 | Filter programs by valid `degree_id` | `GET /api/biodata/programs/?degree_id=2` | 200 | Filtered array | Read-only. |
| BIO-28 | Invalid `degree_id` (`"abc"` or `0`) | `GET /api/biodata/programs/?degree_id=abc` | 400 | `{"degree_id": "Must be a valid integer"}` | None. |

### B10, B11 & B12. `GET` / `POST` / `DELETE /api/biodata/resumes/`
| Test ID | Scenario | Request Input | Expected HTTP Status | Expected Response | Expected Database Result |
| :--- | :--- | :--- | :---: | :--- | :--- |
| BIO-29 | List resumes | `GET /api/biodata/resumes/` | 200 | Array ordered `-file__uploaded_at` | Read-only. |
| BIO-30 | Attach owned `file_ids` | `POST` `{"file_ids": [{{file_id}}]}` | 200 | `{"message": "Resumes saved", "attached_files": [{{file_id}}]}` | `student_resumes` inserted. |
| BIO-31 | Attach foreign/missing `file_id` | `POST` `{"file_ids": [999999]}` | 400 | `{"file_ids": "Invalid or unauthorized file"}` | No write. |
| BIO-32 | Empty `file_ids` | `POST` `{"file_ids": []}` | 400 | `{"file_ids": "At least one resume is required"}` | No write. |
| BIO-33 | Delete existing resume link | `DELETE ?file_id={{file_id}}` | 200 | `{"message": "Resume deleted", "file_id": ...}` | `student_resumes` deleted; `Files` kept. |
| BIO-34 | Delete nonexistent resume link | `DELETE ?file_id=999999` | 404 | `{"detail": "Resume not found"}` | No change. |

### B13 & B14. `GET` / `POST /api/biodata/correction-requests/`
- **`POST` Input:** `reason` (str `1..2000`, required), `changes` (object optional, keys `personal`, `academic`, `semester_results`, `qualifications`).
- **`GET` Query Params:** `status` (`PENDING`/`RESOLVED`/`REJECTED`), `request_id` (`>=1`), `limit` (`1..200`), `offset` (`>=0`).

| Test ID | Scenario | Request Input | Expected HTTP Status | Expected Response | Expected Database Result |
| :--- | :--- | :--- | :---: | :--- | :--- |
| BIO-35 | Valid correction request | `POST` `{"reason": "Update CGPA", "changes": {"academic": {"cgpa": 9.35}}}` | 201 | `{"request_id": ..., "status": "PENDING", "created_at": ...}` | `profile_correction_requests` created; `student_academics` unchanged. |
| BIO-36 | Unsupported section in `changes` | `POST` `{"reason": "X", "changes": {"account": {"reg_no": "123"}}}` | 400 | `{"changes": "Unsupported fields: ..."}` | No write. |
| BIO-37 | Blank `reason` | `POST` `{"reason": "   "}` | 400 | `{"reason": "Invalid length"}` | No write. |
| BIO-38 | Student tries setting `profile_verified` in `changes` | `POST` `{"reason": "Verify", "changes": {"academic": {"profile_verified": 1}}}` | 400 | `{"academic": "Unsupported fields: profile_verified"}` | Blocked. |
| BIO-39 | `GET` own requests filtered by `status` | `GET ?status=PENDING&limit=10&offset=0` | 200 | `{count, limit: 10, offset: 0, requests: [...]}` | Scoped strictly to `self.reg_no`. |
| BIO-40 | `GET` with invalid `status` | `GET ?status=APPROVED` | 400 | `{"status": "Choose PENDING, RESOLVED or REJECTED"}` | None. |

---

## 2 & 3 (cont.). Dynamic JSONB Schemas & Examples

### J1. `job_details` (Free-form JSON Object)
- **Example A (Internship):** `{"location": "Jaipur", "employment_type": "Internship", "skills": ["Python", "SQL"], "bond": "None"}`
- **Example B (Full-Time):** `{"location": "Bengaluru / Hybrid", "employment_type": "FTE", "work_mode": "Hybrid", "notes": "2-round technical"}`

### J2. `eligibility_criteria` (Whitelisted Keys)
- **Whitelisted Keys:** `graduation_batches`, `eligible_degrees`, `eligible_programs`, `min_cgpa`, `min_10th_percentage`, `min_12th_percentage`, `min_diploma_percentage`, `max_active_backlogs`, `max_total_backlogs`, `max_education_gap_years`, `allow_lateral_entry`, `allow_placed_students` (mutually exclusive with `placement_rule`), `placement_rule`.
- **Example A (Open to Batch):** `{"graduation_batches": [2028], "min_cgpa": 7.0, "max_active_backlogs": 0}`
- **Example B (Dream Multiplier):** `{"eligible_degrees": [2], "min_cgpa": 7.5, "min_10th_percentage": 75, "min_12th_percentage": 75, "placement_rule": {"type": "PACKAGE_MULTIPLIER", "value": 2}}`
- **Example C (Unplaced Only, No Lateral Entry):** `{"allow_lateral_entry": false, "placement_rule": {"type": "UNPLACED_ONLY"}}`

### J3. `application_fields` (Dynamic Form Array)
- **Biodata Allowlist (22 fields):** `reg_no`, `name`, `email`, `personal_email`, `phone_no`, `whatsapp_no`, `date_of_birth`, `gender`, `program_id`, `degree_id`, `degree_name`, `degree_code`, `specialization`, `mode`, `admission_year`, `graduation_year`, `cgpa`, `active_backlogs`, `total_backlogs`, `lateral_entry`, `education_gap_years`, `profile_verified`.
- **Custom Types:** `text`, `textarea`, `number`, `email`, `url`, `tel`, `date`, `select`, `multiselect`, `radio`, `checkbox`, `boolean`.
- **Example:**
  ```json
  [
    {"id": "student_name", "label": "Full Name", "source": "biodata", "field": "name", "required": true},
    {"id": "cgpa", "label": "CGPA", "source": "biodata", "field": "cgpa", "required": true},
    {"id": "github", "label": "GitHub", "source": "custom", "type": "url", "required": true},
    {"id": "tracks", "label": "Tracks", "source": "custom", "type": "multiselect", "options": ["Backend", "ML", "DevOps"], "required": true},
    {"id": "relocate", "label": "Willing to relocate", "source": "custom", "type": "boolean", "required": true}
  ]
  ```

### J4. `recruitment_timeline` & `status_history`
- **Timeline Example:** `[{"round_id": 10, "name": "Online Assessment", "date": "2027-01-22"}, {"round_id": 20, "name": "Technical Interview", "date": "2027-01-25T10:00:00+05:30"}]`
- **`status_history` Item:** `{"status": "SHORTLISTED", "round_id": 10, "timestamp": "2027-01-10T06:30:00Z", "performed_by": 1, "performed_by_role": "tpo"}`

---

## 2 & 3 (cont.). Placements APIs (`/api/placement/`)

*(All endpoints below require Student JWT. Non-student / unauthenticated -> `401`/`403`.)*

### P1. `GET /api/placement/jobs/`
- **Output (`200`):** `{"total_jobs": <int>, "jobs": [{job_id, company_name, job_title, job_description, ctc, job_details, eligibility_criteria, recruitment_timeline, updates, opens_at, closes_at, status, created_at, updated_at, is_application_open, edit_allowed, edit_closes_at, edit_window_open}]}` (excludes `DRAFT` jobs).

| Test ID | Scenario | Request Input | Expected HTTP Status | Expected Response | Expected Database Result |
| :--- | :--- | :--- | :---: | :--- | :--- |
| PLC-01 | List visible jobs | GET with student JWT | 200 | `total_jobs`, `jobs[]` (no `DRAFT`, no `application_fields`) | Read-only. |
| PLC-02 | TPO calls student job list | GET with `tpo_token` | 403 | `{"detail": "Access denied"}` | Denied. |

### P2 & P3. `GET` / `POST /api/placement/jobs/{job_id}/apply/`
- **`GET` Output (`200`):** `job_id`, `company_name`, `job_title`, `is_eligible`, `is_application_open`, `already_applied`, `application_status`, `can_apply`, `application_fields` (with `type`, `value`, `readonly`), `edit_allowed`, `edit_closes_at`, `can_edit`.
- **`POST` Input:** `{"answers": {"<field_id>": <value>, ...}}` (defaults to `{}` if `answers` omitted).
- **`POST` Output (`201`):** `{"message": "Application submitted successfully", "application_id": ..., "job_id": ..., "status": "APPLIED", "applied_at": "..."}`.
- **DB Changes:** Locks `JobPostings` row, inserts `JobApplications` (`status="APPLIED"`, `current_round=NULL`, `completed_updates` prefilled with existing `update_id`s, `edit_allowed=False`).

| Test ID | Scenario | Request Input | Expected HTTP Status | Expected Response | Expected Database Result |
| :--- | :--- | :--- | :---: | :--- | :--- |
| PLC-03 | `GET` form when eligible | Eligible student GET | 200 | `is_eligible: true`, `application_fields` (`biodata` fields `readonly: true`) | Read-only. |
| PLC-04 | `GET` form when ineligible | Ineligible student GET | 403 | `{"message": "You are not eligible for this job", "reasons": [...]}` | Read-only. |
| PLC-05 | `GET` draft or missing job | `job_id` of `DRAFT` or `999999` | 404 | `{"detail": "Job not found"}` | None. |
| PLC-06 | `POST` valid application | `{"answers": {"github": "https://github.com/a", "tracks": ["Backend"], "relocate": true}}` | 201 | `status: "APPLIED"`, `application_id` | `job_applications` inserted. |
| PLC-07 | `POST` tries overriding biodata answer (`cgpa: 10`) | `{"answers": {"cgpa": 10, ...}}` | 201 | Created; `answers["cgpa"]` uses DB CGPA | Stored `answers["cgpa"]` == DB CGPA. |
| PLC-08 | `POST` missing required custom field | Omit required `github` | 400 | `{"message": "GitHub is required"}` | Rolled back. |
| PLC-09 | `POST` boolean field given `"true"` string | `{"answers": {"relocate": "true", ...}}` | 400 | `{"message": "Willing to relocate must be true or false"}` | Rolled back. |
| PLC-10 | `POST` multiselect with duplicate item | `{"answers": {"tracks": ["Backend", "Backend"], ...}}` | 400 | `{"message": "Duplicate options for Tracks"}` | Rolled back. |
| PLC-11 | `POST` while window closed (`now >= closes_at` or `status="CLOSED"`) | Valid answers | 400 | `{"message": "Applications are closed"}` | No write. |
| PLC-12 | `POST` duplicate application (or after `WITHDRAWN`) | Repeat `POST` | 400 | `{"message": "You have already applied for this job"}` | No duplicate. |
| PLC-13 | `POST` by ineligible student bypassing GET | Ineligible student valid answers | 403 | `{"message": "You are not eligible for this job", "reasons": [...]}` | No write. |

### P4 & P5. `GET /api/placement/applications/` & `GET /api/placement/applications/{job_id}/`
| Test ID | Scenario | Request Input | Expected HTTP Status | Expected Response | Expected Database Result |
| :--- | :--- | :--- | :---: | :--- | :--- |
| PLC-14 | List owned applications | `GET /api/placement/applications/` | 200 | `total_applications`, `applications[]` with `can_edit`, `can_withdraw`, `pending_updates_count` | Scoped to `self.reg_no`. |
| PLC-15 | Read details for owned job | `GET /api/placement/applications/{{job_id}}/` | 200 | Summary + `job_description`, `answers`, `status_history`, `completed_updates`, `application_fields` | Read-only. |
| PLC-16 | Read non-applied job | `GET /api/placement/applications/999999/` | 404 | `{"detail": "Application not found"}` | None. |

### P6. `PATCH /api/placement/applications/{job_id}/`
- **Action `"EDIT"`:** Exact keys `{"action", "answers"}`. Requires `job.edit_allowed=True`, `now < job.edit_closes_at`, `job.status in ("PUBLISHED","CLOSED")`, `app.status in ("APPLIED","SHORTLISTED","SELECTED")`. Unknown answer keys rejected (`400`).
- **Action `"WITHDRAW"`:** Exact key `{"action"}`. Requires `app.status in ("APPLIED","SHORTLISTED","SELECTED")` and `job.status in ("PUBLISHED","CLOSED")`.

| Test ID | Scenario | Request Input | Expected HTTP Status | Expected Response | Expected Database Result |
| :--- | :--- | :--- | :---: | :--- | :--- |
| PLC-17 | `EDIT` while job edit window open | `{"action": "EDIT", "answers": {"github": "https://github.com/b"}}` | 200 | Updated `answers`, `updated_at` | `answers.github` updated; other answers preserved. |
| PLC-18 | `EDIT` when `edit_allowed=false` or deadline passed | Valid EDIT body | 403 | `{"detail": "Application editing is not allowed"}` | Unchanged. |
| PLC-19 | `EDIT` with extra top-level key or unknown answer key | `{"action": "EDIT", "answers": {"unknown": "x"}}` | 400 | `{"message": "Unknown fields: unknown"}` | Unchanged. |
| PLC-20 | `WITHDRAW` valid `APPLIED`/`SHORTLISTED`/`SELECTED` app | `{"action": "WITHDRAW"}` | 200 | `{"message": "Application withdrawn successfully", "status": "WITHDRAWN", ...}` | `status="WITHDRAWN"`, `withdrawn_at` set, history appended. |
| PLC-21 | `WITHDRAW` already `PLACED` / `REJECTED` / `WITHDRAWN` app or `COMPLETED` job | `{"action": "WITHDRAW"}` | 403 | `{"detail": "Application cannot be withdrawn"}` | Unchanged. |
| PLC-22 | Invalid `action` | `{"action": "DELETE"}` | 400 | `{"message": "Action must be EDIT or WITHDRAW"}` | Unchanged. |

### P7 & P8. `GET` / `POST /api/placement/applications/{job_id}/updates/`
| Test ID | Scenario | Request Input | Expected HTTP Status | Expected Response | Expected Database Result |
| :--- | :--- | :--- | :---: | :--- | :--- |
| PLC-23 | `GET` pending updates | GET on owned application | 200 | `total_pending_updates`, `updates[]` | Read-only. |
| PLC-24 | `POST` valid update | `{"update_id": 1, "answers": {"extra": "val"}}` | 200 | `completed_updates: [..., 1]`, `pending_updates_count` | Merged into `answers`; `update_id` appended to `completed_updates`. |
| PLC-25 | Replay already completed `update_id` | Repeat PLC-24 | 400 | `{"message": "Update already submitted"}` | Unchanged. |
| PLC-26 | Nonexistent `update_id` | `{"update_id": 999, "answers": {}}` | 404 | `{"detail": "Update not found"}` | Unchanged. |
| PLC-27 | Submit update on `REJECTED`/`WITHDRAWN` app | Valid payload | 403 | `{"detail": "Additional information cannot be submitted"}` | Unchanged. |

### P9. `GET /api/placement/my-placements/`
| Test ID | Scenario | Request Input | Expected HTTP Status | Expected Response | Expected Database Result |
| :--- | :--- | :--- | :---: | :--- | :--- |
| PLC-28 | Placed student | GET with student JWT | 200 | `is_placed: true`, `total_placements >= 1`, `highest_ctc`, `placements[]` | Read-only. |
| PLC-29 | Unplaced student (even if `SELECTED`) | GET with student JWT | 200 | `is_placed: false`, `total_placements: 0`, `highest_ctc: null`, `placements: []` | Read-only. |

---

## 2 & 3 (cont.). TPO Admin APIs (`/api/tpo/`)

*(All endpoints below require `TPO Admin` JWT. Student tokens AND non-admin `Tpo` rows e.g. `HOD` receive `403`.)*

### T1. `POST /api/tpo/jobs/create/`
- **Input:** `company_name` (req, `<=255`), `job_title` (req, `<=255`), `job_description` (opt str/null), `ctc` (opt INR decimal `>=0 < 1e10`), `job_details` (`{}`), `eligibility_criteria` (`{}`), `application_fields` (`[]`), `recruitment_timeline` (`[]`), `opens_at`, `closes_at`, `edit_allowed` (`false`), `edit_closes_at` (defaults to `closes_at`), `status` (`"DRAFT"` or `"PUBLISHED"`).
- **Output (`201`):** `{"message": "Job posting created successfully", "job_id": ..., "status": ..., "edit_allowed": ..., "edit_closes_at": ..., "edit_window_open": ...}`.

| Test ID | Scenario | Request Input | Expected HTTP Status | Expected Response | Expected Database Result |
| :--- | :--- | :--- | :---: | :--- | :--- |
| TPO-01 | Create minimal `DRAFT` | `{"company_name": "Acme", "job_title": "SDE"}` | 201 | `job_id`, `status: "DRAFT"` | `job_postings` created (`updates=[]`); no notification row. |
| TPO-02 | Create & publish directly | Valid full payload with `status: "PUBLISHED"`, future `closes_at > opens_at` | 201 | `status: "PUBLISHED"` | `job_postings` created + `notifications` row (`{"all": true}`). |
| TPO-03 | `PUBLISHED` missing dates or `closes_at <= now` | `{"company_name": "A", "job_title": "B", "status": "PUBLISHED"}` | 400 | `{"message": "Application dates are required"}` | No write. |
| TPO-04 | Both `allow_placed_students` and `placement_rule` set | `eligibility_criteria` with both keys | 400 | `{"message": "Use either allow_placed_students or placement_rule"}` | No write. |
| TPO-05 | Package rule on `PUBLISHED` job without positive `ctc` | `ctc: null`, `placement_rule: {"type": "PACKAGE_MULTIPLIER", "value": 2}`, `status: "PUBLISHED"` | 400 | `{"message": "A positive CTC is required for package-based eligibility"}` | No write. |
| TPO-06 | Custom field using biodata allowlist `id` | `application_fields: [{"id": "cgpa", "label": "CGPA", "source": "custom", "type": "number"}]` | 400 | `{"message": "cgpa must use biodata as its source"}` | No write. |
| TPO-07 | Duplicate `round_id` in `recruitment_timeline` | `[{"round_id": 10, "name": "R1"}, {"round_id": 10, "name": "R2"}]` | 400 | `{"message": "Duplicate round ID: 10"}` | No write. |
| TPO-08 | Student or HOD (`role != "TPO Admin"`) calls endpoint | Student or non-admin TPO JWT | 403 | `{"detail": "Access denied"}` | Denied. |

### T2, T3, T4 & T5. `GET /api/tpo/jobs/` & `GET` / `PATCH` / `DELETE /api/tpo/jobs/{job_id}/manage/`
| Test ID | Scenario | Request Input | Expected HTTP Status | Expected Response | Expected Database Result |
| :--- | :--- | :--- | :---: | :--- | :--- |
| TPO-09 | List all TPO jobs | `GET /api/tpo/jobs/` | 200 | `total_jobs`, `jobs[]` across all statuses | Read-only. |
| TPO-10 | Get full job details | `GET /api/tpo/jobs/{{job_id}}/manage/` | 200 | All concrete model fields + `edit_window_open` | Read-only. |
| TPO-11 | Publish `DRAFT` -> `PUBLISHED` | `PATCH` `{"status": "PUBLISHED", "opens_at": "...", "closes_at": "..."}` | 200 | `status: "PUBLISHED"` | `job_postings` updated + `NOTIFICATION` row created. |
| TPO-12 | Modify `application_fields` on `PUBLISHED` job | `PATCH` `{"application_fields": [...]}` | 400 | `{"message": "Use additional information requests to modify published application forms"}` | Unchanged. |
| TPO-13 | Remove used `round_id` from `recruitment_timeline` | `PATCH` `{"recruitment_timeline": []}` (when applicant references round) | 400 | `{"message": "Recruitment rounds already used by applicants cannot be removed"}` | Unchanged. |
| TPO-14 | Reopen `CLOSED` -> `PUBLISHED` without extending `closes_at` | `PATCH` `{"status": "PUBLISHED"}` | 400 | `{"message": "Provide a new deadline to reopen the job"}` | Unchanged. |
| TPO-15 | `CLOSED` -> `COMPLETED` with `edit_allowed: true` | `PATCH` `{"status": "COMPLETED", "edit_allowed": true}` | 400 | `["Completed jobs cannot enable editing"]` | Unchanged. |
| TPO-16 | `CLOSED` -> `COMPLETED` valid | `PATCH` `{"status": "COMPLETED"}` | 200 | `status: "COMPLETED"`, `edit_allowed: false` | Job finalized; notification sent to applicants. |
| TPO-17 | `DELETE` draft with 0 apps | `DELETE /api/tpo/jobs/{{draft_id}}/manage/` | 200 | `{"message": "Draft job deleted successfully"}` | Row deleted. |
| TPO-18 | `DELETE` published job or draft with apps | `DELETE /api/tpo/jobs/{{job_id}}/manage/` | 400 | `{"message": "Only draft jobs can be deleted"}` (or contains apps) | Preserved. |

### T6 & T7. `GET` / `PATCH /api/tpo/jobs/{job_id}/applicants/`
| Test ID | Scenario | Request Input | Expected HTTP Status | Expected Response | Expected Database Result |
| :--- | :--- | :--- | :---: | :--- | :--- |
| TPO-19 | `GET` all applicants | `GET /api/tpo/jobs/{{job_id}}/applicants/` | 200 | `columns` (7 base + `answer_*`), `rows` | Read-only. |
| TPO-20 | `GET` filtered by `round_id` & `status` | `GET ?round_id=10&status=SHORTLISTED` | 200 | Filtered `rows` | Read-only. |
| TPO-21 | `GET` invalid `round_id` or `status` | `GET ?round_id=9999` | 400 | `["Round does not exist"]` | None. |
| TPO-22 | `PATCH` shortlist round 1 with `reject_remaining: true` | `{"reg_nos": ["2427030001"], "status": "SHORTLISTED", "round_id": 10, "reject_remaining": true}` | 200 | `updated_count`, `rejected_remaining_count`, student lists | Selected shortlisted; remaining `APPLIED` rejected; notifications created. |
| TPO-23 | `PATCH` atomic rollback on 1 invalid `reg_no` | `{"reg_nos": ["2427030001", "2427039999"], "status": "SHORTLISTED", "round_id": 10}` | 400 | `{"message": "...", "invalid_reg_nos": ["2427039999"]}` | **Atomic:** zero applicants updated. |
| TPO-24 | `PATCH` `reject_remaining: true` with `REJECTED` | `{"reg_nos": ["2427030001"], "status": "REJECTED", "reject_remaining": true}` | 400 | `["reject_remaining cannot be used with REJECTED"]` | Unchanged. |
| TPO-25 | `PATCH` `SELECTED` directly when timeline has rounds | `{"reg_nos": ["2427030001"], "status": "SELECTED"}` (while `APPLIED`) | 400 | `invalid_reg_nos: ["2427030001"]` | Must be `SHORTLISTED` in final round first. |
| TPO-26 | `PATCH` `PLACED` via applicants endpoint | `{"reg_nos": ["2427030001"], "status": "PLACED"}` | 400 | `["Invalid application status"]` | Must use `/placements/`. |
| TPO-27 | `PATCH` `OFFER_DECLINED` for `SELECTED` student | `{"reg_nos": ["2427030001"], "status": "OFFER_DECLINED"}` | 200 | `{"job_id": ..., "updated_count": 1, "updated_students": ["2427030001"]}` | Status -> `OFFER_DECLINED`; history & notification added. |
| TPO-28 | `PATCH` `OFFER_DECLINED` with extra `round_id` key | `{"reg_nos": ["2427030001"], "status": "OFFER_DECLINED", "round_id": 20}` | 400 | `["Provide only reg_nos and status"]` | Unchanged. |

### T8, T9 & T10. `POST /updates/` & `GET`/`POST /placements/`
| Test ID | Scenario | Request Input | Expected HTTP Status | Expected Response | Expected Database Result |
| :--- | :--- | :--- | :---: | :--- | :--- |
| TPO-29 | Create job update | `POST /updates/` `{"fields": [{"id": "github", "label": "GitHub", "source": "custom", "type": "url", "required": true}]}` | 201 | `{update_id, created_at, fields}` | `job.updates` appended; notifications sent to active statuses. |
| TPO-30 | Duplicate field ID against existing form | `POST /updates/` with existing `id` | 400 | `{"message": "Duplicate field ID: ..."}` | Unchanged. |
| TPO-31 | Confirm placement for `SELECTED` student | `POST /placements/` `{"placements": [{"reg_no": "2427030001", "ctc": 1200000, "stipend": 50000}]}` | 201 | `{job_id, confirmed_count: 1, confirmed_students: ["2427030001"]}` | `student_placements` inserted; app -> `PLACED`; notification created. |
| TPO-32 | Confirm placement for `SHORTLISTED` (non-`SELECTED`) student | `POST /placements/` | 400 | `{"invalid_reg_nos": ["..."], "message": "..."}` | Rolled back. |
| TPO-33 | Duplicate placement confirmation | Repeat TPO-31 | 400 | `invalid_reg_nos` (now `PLACED`, not `SELECTED`) | Blocked. |
| TPO-34 | `GET` confirmed placement results | `GET /placements/` | 200 | `{job_id, total_placements, rows[]}` | Read-only. |

### T11 & T12. `POST /api/tpo/reports/` & `POST /api/tpo/announcements/`
| Test ID | Scenario | Request Input | Expected HTTP Status | Expected Response | Expected Database Result |
| :--- | :--- | :--- | :---: | :--- | :--- |
| TPO-35 | Generate unfiltered report | `POST /api/tpo/reports/` `{}` | 200 | `summary`, `grouped_statistics: []`, `total_rows`, `rows` | Read-only (verified against local DB). |
| TPO-36 | Filtered + grouped + projected report | `{"filters": {"placement_status": "PLACED"}, "group_by": "program", "columns": ["reg_no", "ctc"]}` | 200 | Grouped stats + projected columns | Read-only. |
| TPO-37 | Invalid `group_by` or unknown filter key | `{"group_by": "invalid"}` | 400 | `["Invalid group_by field"]` | None. |
| TPO-38 | `min_ctc > max_ctc` or `date_from > date_to` | `{"filters": {"min_ctc": 1000000, "max_ctc": 500000}}` | 400 | `["Invalid CTC range"]` | None. |
| TPO-39 | Create announcement | `POST /api/tpo/announcements/` `{"title": "Notice", "message": "Body", "recipients": {"all": true}}` | 201 | `{notification_id, type: "ANNOUNCEMENT", ...}` | `notifications` row created. |
| TPO-40 | Empty `recipients: {}` or missing keys | `{"title": "Notice", "message": "Body", "recipients": {}}` | 400 | `{"message": "Recipients must be a non-empty JSON object"}` | No write. |

### T13, T14 & T15. Profile Corrections & Verification (TPO)
| Test ID | Scenario | Request Input | Expected HTTP Status | Expected Response | Expected Database Result |
| :--- | :--- | :--- | :---: | :--- | :--- |
| TPO-41 | List correction requests | `GET /api/tpo/correction-requests/?status=PENDING` | 200 | `{count, limit, offset, requests[]}` | Read-only. |
| TPO-42 | Read student profile | `GET /api/tpo/students/2427030001/profile/` | 200 | `reg_no`, `email`, `personal` (no Aadhaar/PAN), `academic`, `qualifications` | Read-only. |
| TPO-43 | Direct CGPA verification (`cgpa` non-null) | `PATCH` `{"cgpa_verified": true}` | 200 | `academic_result.profile_verified: 1`, `verified_at` set | `student_academics.profile_verified=1`. |
| TPO-44 | Verify CGPA when `cgpa` is `NULL` | `PATCH` `{"cgpa_verified": true}` | 400 | `{"cgpa_verified": "Cannot verify a missing CGPA"}` | Unchanged. |
| TPO-45 | Resolve request with edits + verification | `PATCH` `{"request_id": 1, "status": "RESOLVED", "changes": {"academic": {"cgpa": 9.35}}, "cgpa_verified": true}` | 200 | `status: "RESOLVED"`, updated `profile` | Profile + request updated atomically. |
| TPO-46 | Reject request with remark | `PATCH` `{"request_id": 1, "status": "REJECTED", "remark": "Incorrect"}` | 200 | `status: "REJECTED"`, `academic_result: null` | Request closed; profile untouched. |
| TPO-47 | Reject without `remark` or with `changes` | `PATCH` `{"request_id": 1, "status": "REJECTED"}` | 400 | `{"remark": "A rejection reason is required"}` | Unchanged. |
| TPO-48 | Resolve already-handled request | Replay TPO-45 | 400 | `{"request_id": "This request has already been handled"}` | Unchanged. |

---

## 2 & 3 (cont.). Dashboards APIs (`/api/dash/`)

| Test ID | Scenario | Request Input | Expected HTTP Status | Expected Response | Expected Database Result |
| :--- | :--- | :--- | :---: | :--- | :--- |
| DSH-01 | `GET /api/dash/tpo/` unfiltered | TPO Admin JWT | 200 | 12 keys (`generated_at`, `filters`, `students`, `recruitment`, `applications`, `packages`, `verification`, `department_wise`, `monthly_placements`, `package_distribution`, `multiple_offer_statistics`, `recent_recruitment_activity`) | Read-only (verified against local DB). |
| DSH-02 | `GET /api/dash/tpo/` filtered | `?batch=2028&from_date=2027-01-01&to_date=2027-03-31` | 200 | Cohort & period stats filtered | Read-only. |
| DSH-03 | `GET /api/dash/tpo/` with `from_date > to_date` | `?from_date=2027-05-01&to_date=2027-01-01` | 400 | `["from_date cannot be after to_date"]` | None. |
| DSH-04 | Student/HOD calls TPO dashboard | Student or non-admin TPO JWT | 403 | `{"message": "Access denied"}` | Denied. |
| DSH-05 | `GET /api/dash/student/` | Student JWT | 200 | 18 keys (`student_overview`, `profile_completion`, `verification`, `academic_performance`, `job_statistics`, `application_statistics`, `placement_statistics`, `recommended_jobs`, `upcoming_rounds`, `upcoming_deadlines`, `pending_updates_count`, `pending_updates`, `editable_applications`, `pending_actions_count`, `pending_actions`, `recent_activity`, `placement_offers`, `announcements: []`) | Read-only. |
| DSH-06 | TPO calls student dashboard | TPO JWT | 403 | `{"message": "Access denied"}` | Denied. |

---

## 5. Business Rule Verification Matrix

| Business Rule | Code Evidence | Verdict | Notes / Caveats |
| :--- | :--- | :---: | :--- |
| **Biodata fields students cannot overwrite** | `fill_null_fields()` ([biodata/services.py#L388-L419](file:///c:/Users/princ/OneDrive/Desktop/MUJ%20Atlantic/biodata/services.py#L388-L419)), `save_academic_details()` rules ([biodata/services.py#L755-L779](file:///c:/Users/princ/OneDrive/Desktop/MUJ%20Atlantic/biodata/services.py#L755-L779)), `save_semester_results()` ([biodata/services.py#L692-L694](file:///c:/Users/princ/OneDrive/Desktop/MUJ%20Atlantic/biodata/services.py#L692-L694)), `save_qualification()` (`verified == 1` guard) | **Enforced** | Any non-NULL value (`0`, `false`, `""`) is locked; `cgpa`, `active_backlogs`, `total_backlogs`, `profile_verified`, `verified_at` are excluded from student `POST` rules. |
| **Eligibility on both GET & POST application** | `load_application_form()` ([placements/services.py#L608](file:///c:/Users/princ/OneDrive/Desktop/MUJ%20Atlantic/placements/services.py#L608)), `submit_application()` ([placements/services.py#L656](file:///c:/Users/princ/OneDrive/Desktop/MUJ%20Atlantic/placements/services.py#L656)) | **Enforced** | Both call `require_eligibility(reg_no, job)` and raise `403` with `reasons[]` if ineligible. |
| **Prevent reapplication after withdrawal** | `submit_application()` ([placements/services.py#L661-L664](file:///c:/Users/princ/OneDrive/Desktop/MUJ%20Atlantic/placements/services.py#L661-L664)), `manage_application()` `WITHDRAW` ([placements/services.py#L860-L890](file:///c:/Users/princ/OneDrive/Desktop/MUJ%20Atlantic/placements/services.py#L860-L890)) | **Enforced** | Withdrawal retains the `JobApplications` row (`status="WITHDRAWN"`), and `submit_application()` checks `.filter(job_id=job_id, reg_no_id=reg_no).exists()` regardless of status. |
| **Valid recruitment status transitions** | `manage_job()` ([tpo/services.py#L855-L865](file:///c:/Users/princ/OneDrive/Desktop/MUJ%20Atlantic/tpo/services.py#L855-L865)), `_update_recruitment_stage()` ([tpo/services.py#L1236-L1320](file:///c:/Users/princ/OneDrive/Desktop/MUJ%20Atlantic/tpo/services.py#L1236-L1320)), `update_job_applicants()` ([tpo/services.py#L1490-L1511](file:///c:/Users/princ/OneDrive/Desktop/MUJ%20Atlantic/tpo/services.py#L1490-L1511)), `confirm_placements()` ([tpo/services.py#L1556-L1588](file:///c:/Users/princ/OneDrive/Desktop/MUJ%20Atlantic/tpo/services.py#L1556-L1588)) | **Enforced** | Ordered timeline progression enforced; `PLACED` only via `confirm_placements()` from `SELECTED`; `OFFER_DECLINED` only from `SELECTED`; `COMPLETED` terminal and forces `edit_allowed=False`. |
| **Job-level editing permissions & deadlines** | `job_edit_window_open()` ([placements/services.py#L473-L480](file:///c:/Users/princ/OneDrive/Desktop/MUJ%20Atlantic/placements/services.py#L473-L480)), `can_edit_application()` ([placements/services.py#L700-L704](file:///c:/Users/princ/OneDrive/Desktop/MUJ%20Atlantic/placements/services.py#L700-L704)), `dash/services.py` ([L1365](file:///c:/Users/princ/OneDrive/Desktop/MUJ%20Atlantic/dash/services.py#L1365)) | **Enforced** | Dashboard now delegates to `can_edit_application(application, application.job)`. |
| **CGPA verification invalidation** | `save_academic_details()` ([biodata/services.py#L835-L847](file:///c:/Users/princ/OneDrive/Desktop/MUJ%20Atlantic/biodata/services.py#L835-L847)), `apply_academic()` ([utils/profile_corrections.py#L291-L304](file:///c:/Users/princ/OneDrive/Desktop/MUJ%20Atlantic/utils/profile_corrections.py#L291-L304)) | **Enforced** | Both student SGPA additions and TPO SGPA/CGPA edits reset `profile_verified=0, verified_at=None` unless `cgpa_verified: true` is explicitly supplied by TPO. (Caveat: semesters 6–8 lack `SEMESTER_CREDITS`.) |
| **File size, format & ownership** | `validate_file()` ([utils/filemanager.py#L99-L130](file:///c:/Users/princ/OneDrive/Desktop/MUJ%20Atlantic/utils/filemanager.py#L99-L130)), `validate_file_ids()` ([biodata/services.py#L856-L905](file:///c:/Users/princ/OneDrive/Desktop/MUJ%20Atlantic/biodata/services.py#L856-L905)) | **Enforced in helpers / Deferred HTTP** | PDF signature (`%PDF-`), 5 MiB limit, and `uploaded_by_student=reg_no` ownership are enforced; standalone upload/view HTTP routes are deferred. |
| **JSONB data preservation** | `merge_application_answers()` ([placements/services.py#L548-L603](file:///c:/Users/princ/OneDrive/Desktop/MUJ%20Atlantic/placements/services.py#L548-L603)), `submit_application_update()` ([placements/services.py#L956-L966](file:///c:/Users/princ/OneDrive/Desktop/MUJ%20Atlantic/placements/services.py#L956-L966)), `manage_job()` (`application_fields` lock) | **Enforced** | Partial edits & update submissions merge over `dict(existing_answers)` without deleting earlier answers; published `application_fields` are immutable. |
| **Transaction atomicity & lock ordering** | `@transaction.atomic` + `select_for_update()` across `accounts`, `biodata`, `placements` (job -> app), `tpo` (job -> apps), `utils/profile_corrections.py` | **Enforced** | Consistent lock order (`job -> application`; `student -> academics/qualifications`) prevents deadlocks and partial writes. |
| **Role-based access control** | `StudentAPIView`, `StudentPlacementView`, `TPOAdminView`, `TpoDashboard`, `StudentDashboard` | **Enforced** | Student endpoints require `role=="student"` + active `Students` row; TPO endpoints require `role=="tpo"` + `Tpo.role__iexact=="TPO Admin"` (blocking HODs). |
| **Password security & JWT revocation** | `accounts/Auth.py` ([L24-L154](file:///c:/Users/princ/OneDrive/Desktop/MUJ%20Atlantic/accounts/Auth.py#L24-L154)), `accounts/service.py`, `atlan/settings.py` (`AtlantixJWTAuthentication` everywhere) | **Enforced** | PBKDF2 hashing, HMAC `password_stamp` invalidates tokens on password change/reset, `revoked_access_tokens` checked on every request. |
| **Notification recipient filtering** | `utils/notifications.py`, `tpo/services.py` ([L1620-L1743](file:///c:/Users/princ/OneDrive/Desktop/MUJ%20Atlantic/tpo/services.py#L1620-L1743)) | **Deferred** | Creation requires non-empty `recipients` dict and persists targeted `reg_nos` / `{"all": true}`, but student read/filter API is unimplemented. |

---

## 7. Frontend Integration Verification (`frontend/src/`)

Comparison of the existing Next.js frontend code against the live Django URLconf and views reveals **widespread contract drift** (the frontend was scaffolded against an earlier/proposed REST design).

### 7.1 Endpoint & Proxy Mismatches

| Frontend Location | Frontend Calls / Config | Actual Django Backend | Impact |
| :--- | :--- | :--- | :--- |
| [frontend/src/lib/config/constants.ts#L15-L27](file:///c:/Users/princ/OneDrive/Desktop/MUJ%20Atlantic/frontend/src/lib/config/constants.ts#L15-L27) | `ALLOWED_PROXY_PREFIXES` (`"/accounts/"`, `"/students/"`, `"/jobs/"`, `"/applications/"`, `"/offers/"`, etc.) | `/api/accounts/`, `/api/biodata/`, `/api/placement/`, `/api/tpo/`, `/api/dash/` | **All** `/api/proxy/*` calls to real Django paths fail with `404`. |
| [frontend/src/app/api/auth/login/route.ts#L28](file:///c:/Users/princ/OneDrive/Desktop/MUJ%20Atlantic/frontend/src/app/api/auth/login/route.ts#L28), [#L62](file:///c:/Users/princ/OneDrive/Desktop/MUJ%20Atlantic/frontend/src/app/api/auth/login/route.ts#L62) | `POST /accounts/logon/` then `GET /accounts/me/` | `POST /api/accounts/login/` (no `/accounts/me/` exists) | Login fails (`404`). |
| [frontend/src/app/api/auth/validate/route.ts#L5](file:///c:/Users/princ/OneDrive/Desktop/MUJ%20Atlantic/frontend/src/app/api/auth/validate/route.ts#L5) | `POST /accounts/validate/` | `POST /api/accounts/validateotp/` | OTP validation fails (`404`). |
| [signup](file:///c:/Users/princ/OneDrive/Desktop/MUJ%20Atlantic/frontend/src/app/api/auth/signup/route.ts#L5), [resetpw](file:///c:/Users/princ/OneDrive/Desktop/MUJ%20Atlantic/frontend/src/app/api/auth/resetpw/route.ts#L5), [newpw](file:///c:/Users/princ/OneDrive/Desktop/MUJ%20Atlantic/frontend/src/app/api/auth/newpw/route.ts#L5), [logout](file:///c:/Users/princ/OneDrive/Desktop/MUJ%20Atlantic/frontend/src/app/api/auth/logout/route.ts#L20) | `/accounts/signup/`, `/accounts/resetpw/`, `/accounts/newpw/`, `/accounts/logout/` | `/api/accounts/...` | All 4 miss `/api/` prefix (`404`). |
| [use-auth.ts#L95](file:///c:/Users/princ/OneDrive/Desktop/MUJ%20Atlantic/frontend/src/features/auth/hooks/use-auth.ts#L95) | `apiFetch("/accounts/change-password/")` | `POST /api/accounts/change-password/` | Wrong URL + proxy does not rotate session cookie with returned `token`. |
| [use-dashboard.ts](file:///c:/Users/princ/OneDrive/Desktop/MUJ%20Atlantic/frontend/src/features/home/hooks/use-dashboard.ts#L16-L32) | `/students/me/dashboard/`, `/students/me/completeness/`, `/applications/` | `GET /api/dash/student/`, `GET /api/placement/applications/` | Non-existent paths (`404`). |
| [use-profile.ts](file:///c:/Users/princ/OneDrive/Desktop/MUJ%20Atlantic/frontend/src/features/profile/hooks/use-profile.ts#L18-L137) & [use-onboarding.ts](file:///c:/Users/princ/OneDrive/Desktop/MUJ%20Atlantic/frontend/src/features/onboarding/hooks/use-onboarding.ts#L11-L59) | `GET`/`PATCH /students/me/`, `/students/me/academics/`, `/students/me/resumes/:id/download/`, `/cycles/`, `/support/requests/` | `/api/biodata/personal/` (`GET`/`POST`), `/api/biodata/academic/` (`GET`/`POST`), `/api/biodata/resumes/` (`GET`/`POST`/`DELETE ?file_id=`), `/api/biodata/correction-requests/` | Wrong paths, HTTP verbs (`PATCH` vs `POST`), and multipart upload assumptions. |
| [use-jobs.ts](file:///c:/Users/princ/OneDrive/Desktop/MUJ%20Atlantic/frontend/src/features/jobs/hooks/use-jobs.ts#L21-L54), [use-applications.ts](file:///c:/Users/princ/OneDrive/Desktop/MUJ%20Atlantic/frontend/src/features/applications/hooks/use-applications.ts#L11-L20), [use-offers.ts](file:///c:/Users/princ/OneDrive/Desktop/MUJ%20Atlantic/frontend/src/features/offers/hooks/use-offers.ts#L11-L37) | `/jobs/`, `/jobs/:id/`, `/applications/`, `POST /applications/:id/withdraw/`, `/offers/`, `/offers/:id/accept/` | `/api/placement/jobs/`, `GET`/`POST /api/placement/jobs/{id}/apply/`, `/api/placement/applications/`, `PATCH /api/placement/applications/{job_id}/`, `/api/placement/my-placements/` | Wrong paths, methods, and nonexistent offer accept/decline routes. |
| [use-notifications.ts](file:///c:/Users/princ/OneDrive/Desktop/MUJ%20Atlantic/frontend/src/features/notifications/hooks/use-notifications.ts#L15-L83), [use-announcements.ts](file:///c:/Users/princ/OneDrive/Desktop/MUJ%20Atlantic/frontend/src/features/announcements/hooks/use-announcements.ts#L12), [use-calendar.ts](file:///c:/Users/princ/OneDrive/Desktop/MUJ%20Atlantic/frontend/src/features/calendar/hooks/use-calendar.ts#L12) | `/notifications/*`, `/announcements/`, `/calendar/` | No student read endpoints implemented | Non-existent backend endpoints (`404`). |
| [use-admin.ts](file:///c:/Users/princ/OneDrive/Desktop/MUJ%20Atlantic/frontend/src/features/admin/hooks/use-admin.ts#L26-L82) | `/admin/students/`, `/admin/imports/`, `/admin/students/:regNo/flag/` | `/api/tpo/*`, `/api/dash/tpo/` | Non-existent backend endpoints (`404`). |

### 7.2 Auth, Payload & Error Handling Mismatches

1. **First-Login Challenge Handling (`login/route.ts#L45-L52`):** Expects `logonData.token` unconditionally and returns `502` when absent; student first login returns `password_change_token` without `token`.
2. **JWT Claim Expectations (`jwt.ts#L68-L79`):** Expects `email`, `full_name`, `must_change_password`, `onboarding_step`, `onboarding_complete` inside the JWT; Django only puts `user_id`, `role`, `purpose`, `password_stamp`, `jti`, `exp` into the JWT.
3. **Password Rotation Cookie Sync (`use-auth.ts#L95`):** Calling `/api/proxy/.../change-password/` does not update the `HttpOnly` cookie with the newly returned `token`, breaking the session immediately because `password_stamp` changes.
4. **Error Envelope Normalization (`proxy-utils.ts#L242-L259`):** Only extracts `payload.message ?? payload.detail` and `payload.fields`, discarding DRF top-level field errors (`{"email": "..."}`), list responses (`["..."]`), `reasons[]`, and `invalid_reg_nos[]`.
5. **Case-Mapper Mutation (`client.ts#L65, L107`):** `toCamelCase` / `toSnakeCase` transforms JSON keys recursively unless `raw: true`, which mutates dynamic `application_fields` `id`s, `answers` keys, and `JobApplicants` `columns`/`rows`.
6. **Trailing Slash Stripping (`client.ts#L32`):** `buildUrl` strips trailing slashes on client requests (re-added only in `proxy/[...path]/route.ts`, not if calling Django directly).
