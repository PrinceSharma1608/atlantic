# Atlantix: Complete API & Frontend Integration Guide

**Manipal University Jaipur — Placement & Recruitment Portal**  
**Document Purpose:** Complete, unambiguous engineering specification for building the Student and TPO Admin frontend applications from scratch against the live Django REST Framework (`atlan`) backend.  
**Source Authority:** Verified directly from the live backend source code (`atlan/`, `accounts/`, `biodata/`, `placements/`, `tpo/`, `dash/`, `database/`, `utils/`). Every URL, HTTP method, request key, validator, response key, and edge case below reflects what the backend actually executes.

---

## Table of Contents

1. [System Architecture, Route Map & API Conventions](#1-system-architecture-route-map--api-conventions)
2. [Accounts & Authentication APIs](#2-accounts--authentication-apis)
3. [Student Biodata, Academic Records & Documents APIs](#3-student-biodata-academic-records--documents-apis)
4. [Shared Job Configuration, Eligibility & Status Contract](#4-shared-job-configuration-eligibility--status-contract)
5. [Student Placement & Application APIs](#5-student-placement--application-apis)
6. [TPO Recruitment & Placement Management APIs](#6-tpo-recruitment--placement-management-apis)
7. [Profile Corrections & CGPA Verification APIs](#7-profile-corrections--cgpa-verification-apis)
8. [Dashboards, Reports & Announcements APIs](#8-dashboards-reports--announcements-apis)
9. [Frontend Implementation Specification (Build from Scratch)](#9-frontend-implementation-specification-build-from-scratch)
10. [Verified Backend Caveats & Deferred Features](#10-verified-backend-caveats--deferred-features)

---

## 1. System Architecture, Route Map & API Conventions

### 1.1 Backend Modules

| App / Module | Responsibility |
| :--- | :--- |
| `accounts` | Student signup, unified student/TPO login, first-login forced password change, OTP password reset, voluntary password change, and JWT logout revocation. |
| `biodata` | Student personal details, academic details, semester SGPAs, previous qualifications, master degree/program lookups, resume links, and student-submitted profile correction requests. |
| `placements` | Student-facing visible job listings, dynamic eligibility checks, dynamic application form rendering/submission, application tracking, edit/withdraw actions, additional info updates, and confirmed placements. |
| `tpo` | TPO Admin job creation/lifecycle management, spreadsheet-ready applicant grid, bulk round shortlisting/rejection/selection/offer-decline, additional info requests, confirmed placement recording, announcements, student profile correction resolution, and placement reports. |
| `dash` | Aggregated Student Dashboard and TPO Admin Dashboard analytics. |
| `database` / `utils` | Unmanaged PostgreSQL ORM models (`database/models.py`), Backblaze B2 S3 storage (`utils/storage.py`), file helper functions (`utils/filemanager.py`), notification record creation (`utils/notifications.py`), and profile correction transactional services (`utils/profile_corrections.py`). |

### 1.2 Authoritative URL Map (32 Endpoints / 47 HTTP Operations)

All paths below are relative to the backend base URL (e.g. `http://127.0.0.1:8000`). **Trailing slashes are mandatory** on every Django route.

#### Accounts (`/api/accounts/`)

| Access | Method(s) | Full Path | View Class |
| :--- | :--- | :--- | :--- |
| Public | `POST` | `/api/accounts/signup/` | `Signup` |
| Public | `POST` | `/api/accounts/login/` | `Login` |
| Public | `POST` | `/api/accounts/resetpw/` | `resetPassword` |
| Public | `POST` | `/api/accounts/validateotp/` | `validateOTP` |
| Public | `POST` | `/api/accounts/newpw/` | `changePassword` |
| Challenge or JWT | `POST` | `/api/accounts/change-password/` | `ChangePassword` |
| JWT (Student/TPO) | `POST` | `/api/accounts/logout/` | `Logout` |

#### Biodata (`/api/biodata/`) — All Student-only

| Access | Method(s) | Full Path | View Class |
| :--- | :--- | :--- | :--- |
| Student | `GET`, `POST` | `/api/biodata/personal/` | `PersonalDetails` |
| Student | `GET`, `POST` | `/api/biodata/academic/` | `AcademicDetails` |
| Student | `GET`, `POST`, `DELETE` | `/api/biodata/qualifications/` | `OtherQualifications` |
| Student | `GET` | `/api/biodata/degrees/` | `Degrees` |
| Student | `GET` | `/api/biodata/programs/` | `Programs` |
| Student | `GET`, `POST`, `DELETE` | `/api/biodata/resumes/` | `Resumes` |
| Student | `GET`, `POST` | `/api/biodata/correction-requests/` | `ProfileCorrectionRequests` |

#### Placements (`/api/placement/` — singular `placement`) — All Student-only

| Access | Method(s) | Full Path | View Class |
| :--- | :--- | :--- | :--- |
| Student | `GET` | `/api/placement/jobs/` | `ListJobs` |
| Student | `GET`, `POST` | `/api/placement/jobs/{job_id}/apply/` | `ApplyJob` |
| Student | `GET` | `/api/placement/applications/` | `MyApplications` |
| Student | `GET`, `PATCH` | `/api/placement/applications/{job_id}/` | `ManageApplication` |
| Student | `GET`, `POST` | `/api/placement/applications/{job_id}/updates/` | `ApplicationUpdates` |
| Student | `GET` | `/api/placement/my-placements/` | `MyPlacements` |

#### TPO Admin (`/api/tpo/`) — All TPO Admin-only (`role == "tpo"` and DB `Tpo.role` case-insensitively equals `"TPO Admin"`)

| Access | Method(s) | Full Path | View Class |
| :--- | :--- | :--- | :--- |
| TPO Admin | `POST` | `/api/tpo/jobs/create/` | `CreateJobPosting` |
| TPO Admin | `GET` | `/api/tpo/jobs/` | `ListJobPostings` |
| TPO Admin | `GET`, `PATCH`, `DELETE` | `/api/tpo/jobs/{job_id}/manage/` | `ManageJob` |
| TPO Admin | `GET`, `PATCH` | `/api/tpo/jobs/{job_id}/applicants/` | `JobApplicants` |
| TPO Admin | `POST` | `/api/tpo/jobs/{job_id}/updates/` | `JobUpdates` |
| TPO Admin | `GET`, `POST` | `/api/tpo/jobs/{job_id}/placements/` | `PlacementResults` |
| TPO Admin | `POST` | `/api/tpo/reports/` | `GenerateReport` |
| TPO Admin | `POST` | `/api/tpo/announcements/` | `Announcements` |
| TPO Admin | `GET` | `/api/tpo/correction-requests/` | `ProfileCorrectionRequests` |
| TPO Admin | `GET`, `PATCH` | `/api/tpo/students/{reg_no}/profile/` | `ManageStudentProfile` |

#### Dashboards (`/api/dash/`)

| Access | Method(s) | Full Path | View Class |
| :--- | :--- | :--- | :--- |
| TPO Admin | `GET` | `/api/dash/tpo/` | `TpoDashboard` |
| Student | `GET` | `/api/dash/student/` | `StudentDashboard` |

#### Schema & Admin

- `GET /api/schema/` — OpenAPI schema (`drf-spectacular`)
- `GET /swagger/` — Swagger UI
- `GET /redoc/` — ReDoc UI
- `/admin/` — Django Admin

---

### 1.3 HTTP Headers, Identity & Token Handling

Every JSON request must send:
```http
Content-Type: application/json
Accept: application/json
```
Every authenticated request must send:
```http
Authorization: Bearer <access_token>
```

**JWT Claims & Session Rules (`accounts/Auth.py`):**
- Access token lifetime is **1 hour** (`ACCESS_TOKEN_LIFETIME = timedelta(hours=1)`). There is **no refresh token endpoint**; on `401`, clear local session state and redirect to Login.
- Claims inside the JWT payload:
  - `user_id`: 10-digit string (e.g. `"2427030001"`) for students, or positive integer (e.g. `1`) for TPO.
  - `role`: `"student"` or `"tpo"`.
  - `purpose`: `"access"`.
  - `password_stamp`: server HMAC of password hash (invalidates all prior tokens immediately upon password change/reset).
  - `jti`, `exp`: checked against `revoked_access_tokens` on every authenticated request via `AtlantixJWTAuthentication`.
- **Never** trust client-supplied registration numbers or roles for authorization. Student endpoints derive identity exclusively from `request.auth`.
- **TPO Admin vs non-admin TPO:** Login issues a token with `"role": "tpo"` for any row in `tpo`, but every TPO endpoint queries `Tpo.objects.filter(tpo_id=..., role__iexact="TPO Admin")`. A TPO user whose DB role is not `"TPO Admin"` (e.g. HOD) receives `403` on TPO endpoints.

### 1.4 HTTP Status Codes & Error Formats

| HTTP Code | Meaning & Required Frontend Action |
| :--- | :--- |
| `200` | Success. Parse endpoint-specific payload. |
| `201` | Resource created (`CreateJobPosting`, `JobUpdates`, `PlacementResults`, `Announcements`, `ApplyJob` POST, `biodata/correction-requests/` POST). Refresh dependent lists. |
| `400` | Validation error, malformed JSON, invalid state transition, or duplicate application. Preserve user input and render field-level or banner errors. |
| `401` | Missing, expired, revoked, or invalid JWT, or invalid login credentials / challenge token. Clear session token (except during login form submission) and redirect to `/login`. |
| `403` | Authenticated user lacks role/permission, is ineligible (`ApplyJob`), edit window is closed, or record is locked/verified (`DELETE qualification` when `verified == 1`). |
| `404` | Resource does not exist or is not owned by the caller. |
| `409` | Conflict — returned on duplicate student registration (`AlreadyRegistered` during signup) or `FileInUse` (if file deletion is invoked while linked). |
| `503` | Temporary downstream failure (`MailUnavailable` on signup email failure; `StorageUnavailable` on Backblaze B2 failure). Never show success on 503. |

**Important — Non-Uniform Error Shapes:**  
DRF views return multiple error formats depending on whether `ValidationError` / `ValueError` / custom exceptions were raised:
1. String message: `{"detail": "..."}` or `{"message": "..."}`
2. List of strings: `["Expected a JSON object"]` or `["Company name is required"]`
3. Field-keyed object: `{"email": "Invalid university email"}` or `{"new_password": ["..."]}`
4. Structured details: `{"message": "You are not eligible for this job", "reasons": [...]}` or `{"message": "...", "invalid_reg_nos": [...]}`

**Mandatory Frontend Error Parser:** Write one defensive error normalizer that handles:
- `typeof payload === "string"`
- `Array.isArray(payload)` -> join messages
- `payload.message` (+ optional `payload.reasons` / `payload.invalid_reg_nos`)
- `payload.detail`
- Key-value map of field names -> `string | string[]` -> surface inline on matching form fields + summary toast.

### 1.5 Global Data Conventions

- **Registration numbers (`reg_no`):** Always **10-character ASCII numeric strings** (e.g. `"2427030001"`). Never coerce to integer or strip leading zeros.
- **Monetary values (`ctc`, `stipend`):** Stored and exchanged in **Indian Rupees (INR)** (e.g., `1200000` or `"1200000.00"` for 12 LPA), **not** in LPA. Divide by `100000` only for display formatting (`12.00 LPA`). Up to 2 decimal places, `>= 0` and `< 10,000,000,000`.
- **Decimal serialization:** Django `Decimal` values in DRF responses may serialize as either JSON numbers (`9.4`) or strings (`"9.40"`). Parse defensively as `Number` / decimal string without assuming trailing zeros.
- **Dates & Timestamps:**
  - Dates (`date_of_birth`, `date_from`, `date_to`): `YYYY-MM-DD`.
  - Timestamps: ISO 8601 strings with offset (e.g. `2027-01-10T06:30:00Z` or `+05:30`). Server time (`Asia/Kolkata` / UTC) is authoritative; render to user in `Asia/Kolkata` (`IST`) and re-fetch state when a countdown expires.
- **`null` vs `0` vs `false` vs `""`:** Treat them strictly distinctly. In fill-once biodata endpoints, `0` and `false` are **non-null populated values** (locked), whereas `null` is unfilled. Blank strings `""` are rejected by text validators.

---

## 2. Accounts & Authentication APIs

Source: [accounts/views.py](file:///c:/Users/princ/OneDrive/Desktop/MUJ%20Atlantic/accounts/views.py), [accounts/service.py](file:///c:/Users/princ/OneDrive/Desktop/MUJ%20Atlantic/accounts/service.py), [accounts/Auth.py](file:///c:/Users/princ/OneDrive/Desktop/MUJ%20Atlantic/accounts/Auth.py), [accounts/urls.py](file:///c:/Users/princ/OneDrive/Desktop/MUJ%20Atlantic/accounts/urls.py).

### 2.1 Student Signup
`POST /api/accounts/signup/` — **Public** (`authentication_classes = []`, `AllowAny`)

- **Request Body:**
  ```json
  {
    "email": "sample.2427030001@muj.manipal.edu"
  }
  ```
- **Validation & Server Behavior:**
  - `email` is trimmed and lowercased, max 254 chars.
  - Must match regex `[a-zA-Z]+\.(24[0-9]{8})@muj\.manipal\.edu`.
  - Extracts 10-digit `reg_no` after the last `.` before `@`.
  - Checks `Students` for duplicate `reg_no` or `email` (case-insensitive) -> `409 Conflict` (`{"detail": "Already registered"}`).
  - Looks up `master_directory` by `reg_no`:
    - If found, `master_directory.email` (case-insensitive) **must** match the submitted `email` (otherwise `400 {"email": "Email does not match the master directory"}`). Preloads `name`, `program_id` (only if unique active `REGULAR` program matches), and `admission_year`.
    - If not found in `master_directory`, creates `Students` and `StudentAcademics` with `name=null`, `program_id=null`, `admission_year=null`.
  - Generates a 16-char alphanumeric temporary password, stores its hash with `last_login=None`, and emails it via Gmail SMTP. If email fails, the DB transaction rolls back completely and returns `503`.
- **Success Response (`200`):**
  ```json
  {
    "message": "Password sent successfully"
  }
  ```
- **Errors:** `400` (invalid JSON / invalid email / directory email mismatch), `409` (already registered), `503` (mail unavailable).

---

### 2.2 Unified Login (Student & TPO)
`POST /api/accounts/login/` — **Public**

- **Request Body:**
  ```json
  {
    "email": "sample.2427030001@muj.manipal.edu",
    "password": "TemporaryPassword123"
  }
  ```
- **Routing by Email Domain:**
  - `@muj.manipal.edu` -> queries `Students` (`is_active=True`) -> `role = "student"`.
  - `@jaipur.manipal.edu` -> queries `Tpo` -> `role = "tpo"`.
  - Any other domain -> `401` (`{"message": "Invalid credentials"}`).
- **Validation:** `password` must be a string of length `1..256` (otherwise `400 {"password": "Password is required or invalid"}`). Supports upgrading legacy plaintext DB passwords on first valid login.
- **Success Response — Case A: Student First Login (`last_login is None`) (`200`):**
  ```json
  {
    "first_login": true,
    "password_change_required": true,
    "password_change_token": "<signed_challenge_token>",
    "expires_in": 600
  }
  ```
  - **No JWT access token is returned.** The student cannot call any protected API until they complete `POST /api/accounts/change-password/` using `password_change_token`.
  - Challenge token is valid for **600 seconds (10 minutes)** and becomes invalid as soon as `last_login` is set or password changes.
- **Success Response — Case B: Normal Student or TPO Login (`200`):**
  ```json
  {
    "token": "<jwt_access_token>",
    "first_login": false,
    "password_change_required": false,
    "role": "student"
  }
  ```
  - `role` is `"student"` or `"tpo"`. Updates `Students.last_login` for students.
- **Errors:** `400` (malformed body / missing email or password), `401` (`{"message": "Invalid credentials"}`).

---

### 2.3 Request Forgot-Password OTP
`POST /api/accounts/resetpw/` — **Public**

- **Request Body:**
  ```json
  {
    "email": "sample.2427030001@muj.manipal.edu"
  }
  ```
- **Behavior:**
  - Student-only (`@muj.manipal.edu`).
  - Generates a 7-digit numeric OTP, valid for **5 minutes**, max **5 failed attempts**, **60-second** silent resend cooldown.
  - Stored as a 64-char SHA-256 salted HMAC digest in `email_otps`.
  - Always returns `200` for valid-shaped emails (even if the student does not exist, cooldown is active, or mail delivery fails) so account existence is never leaked.
- **Success Response (`200`):**
  ```json
  {
    "message": "If the account exists, an OTP will be sent."
  }
  ```
- **Errors:** `400` (missing/non-string/overlong `email` or non-object JSON).

---

### 2.4 Validate OTP (Optional Preview Step)
`POST /api/accounts/validateotp/` — **Public**

- **Request Body:**
  ```json
  {
    "email": "sample.2427030001@muj.manipal.edu",
    "otp": "1234567"
  }
  ```
- **Behavior:**
  - Validates 7-digit OTP without consuming it (so the user can proceed to the "enter new password" step).
  - **Failed attempts increment `attempts` atomically** and persist even though a `400` is returned. At 5 failed attempts or after 5 minutes, all further checks fail until a new OTP is requested (after cooldown).
- **Success Response (`200`):**
  ```json
  {
    "message": "OTP validated successfully"
  }
  ```
- **Errors:** `400` (`{"message": "Invalid or expired OTP"}` or email validation error).

---

### 2.5 Complete Forgot-Password Reset with OTP
`POST /api/accounts/newpw/` — **Public**

- **Request Body:**
  ```json
  {
    "email": "sample.2427030001@muj.manipal.edu",
    "otp": "1234567",
    "new_password": "StrongNewPassword!2027"
  }
  ```
- **Behavior:**
  - Validates `new_password` (string, `8..128` chars, passes Django `AUTH_PASSWORD_VALIDATORS`, cannot equal current password).
  - Re-validates the OTP atomically, updates password, **deletes the OTP record** (single-use), and if `student.last_login is None`, sets `last_login` to `now` (completing first-login requirement).
  - Invalidates all prior JWTs via changed `password_stamp`.
  - **Does not issue a JWT** — frontend must route user to Login.
- **Success Response (`200`):**
  ```json
  {
    "message": "Password changed successfully"
  }
  ```
- **Errors:** `400` (`{"message": "Invalid or expired OTP"}` or `{"new_password": ...}`).

---

### 2.6 Change Password (Two Modes)
`POST /api/accounts/change-password/` — **Challenge Token OR Authenticated JWT** (`AtlantixJWTAuthentication`, `AllowAny`)

#### Mode A — First-Login Mandatory Password Change (no `Authorization` header)
- **Request Body:**
  ```json
  {
    "password_change_token": "<signed_challenge_token>",
    "new_password": "StrongNewPassword!2027"
  }
  ```
- **Rules:** Do **not** send both `Authorization: Bearer ...` and `password_change_token` -> returns `400` (`"Send either the password-change token or an access token, not both"`).
- **Behavior:** Validates challenge token (`max_age=600`, `last_login is None`), validates `new_password`, sets password & `last_login`, deletes any pending reset OTP, and returns a live student JWT.

#### Mode B — Voluntary Authenticated Password Change (Student or TPO)
- **Headers:** `Authorization: Bearer <access_token>`
- **Request Body:**
  ```json
  {
    "current_password": "OldPassword!2027",
    "new_password": "DifferentNewPassword!2027"
  }
  ```
- **Behavior:** Verifies `current_password`, validates `new_password` (cannot match current password), updates password (and `last_login` + clears reset OTP for students), invalidates all older JWTs via new `password_stamp`, and returns a fresh JWT. **Frontend must replace the stored token with the newly returned `token`.**

- **Success Response (Both Modes, `200`):**
  ```json
  {
    "message": "Password changed successfully",
    "token": "<new_jwt_access_token>",
    "first_login": false,
    "password_change_required": false,
    "role": "student"
  }
  ```
- **Errors:** `400` (password validation, missing challenge token, sending both tokens), `401` (no auth when no `password_change_token`, expired/invalid challenge token, wrong `current_password`, invalid/revoked JWT).

---

### 2.7 Logout
`POST /api/accounts/logout/` — **Authenticated JWT (Student or TPO)**

- **Headers:** `Authorization: Bearer <access_token>`
- **Request Body:** None (`request=None`).
- **Behavior:** Inserts token's `jti` into `revoked_access_tokens` until `exp + leeway` and cleans up expired revocations. Any subsequent request with this token fails with `401`.
- **Success Response (`200`):**
  ```json
  {
    "message": "Logged out successfully"
  }
  ```

---

## 3. Student Biodata, Academic Records & Documents APIs

Source: [biodata/views.py](file:///c:/Users/princ/OneDrive/Desktop/MUJ%20Atlantic/biodata/views.py), [biodata/services.py](file:///c:/Users/princ/OneDrive/Desktop/MUJ%20Atlantic/biodata/services.py), [biodata/urls.py](file:///c:/Users/princ/OneDrive/Desktop/MUJ%20Atlantic/biodata/urls.py).

**Core Fill-Once Rule (Applies to `personal/`, `academic/`, `qualifications/`):**
- If an existing DB column is **non-NULL** (including `0`, `false`, or `""`), student `POST` **silently ignores** any incoming value for that field (even if invalid!) and keeps the DB value.
- If an existing DB column is **NULL**, a valid non-null incoming value is validated and saved; `null` or omitted leaves it `NULL`; an invalid non-null value returns `400` and rolls back the entire transaction.
- Blank strings (`""` or whitespace-only) are rejected for text fields.
- Unrecognized keys are silently ignored by `fill_null_fields`.
- **Never** send `null` expecting to clear an existing value. To change an already-populated field, students must submit a Profile Correction Request (Section 7).

---

### 3.1 Get Personal Details
`GET /api/biodata/personal/` — **Student**

- **Request Body:** None.
- **Success Response (`200`):**
  ```json
  {
    "reg_no": "2427030001",
    "name": "Sample Student",
    "email": "sample.2427030001@muj.manipal.edu",
    "personal_email": null,
    "phone_no": "9876543210",
    "whatsapp_no": null,
    "date_of_birth": "2005-08-16",
    "gender": null,
    "aadhaar_no": null,
    "pan_no": null
  }
  ```
  - If no `student_personal` row exists yet, personal fields are returned as `null` without creating a row.
  - When stored, `aadhaar_no` and `pan_no` are decrypted and masked (`"********1234"`, `"******123X"`). **Frontend must never prefill masked strings back into editable inputs.**
  - *(See Section 10.1 regarding current `FIELD_ENCRYPTION_KEY` and DB column width caveats for Aadhaar/PAN.)*

---

### 3.2 Save Missing Personal Details
`POST /api/biodata/personal/` — **Student**

- **Accepted Fields (all optional; fill-once when currently `NULL`):**
  - `name`: string, trimmed, `1..150` chars (updates `students.name`)
  - `personal_email`: valid email, trimmed, `1..254` chars
  - `phone_no`: string matching regex `[6-9][0-9]{9}` (10 digits starting with 6–9; **not** trimmed)
  - `whatsapp_no`: string matching regex `[6-9][0-9]{9}`
  - `date_of_birth`: `YYYY-MM-DD`, valid calendar date, must be `<= today`
  - `gender`: string, trimmed, `1..20` chars (free text; no fixed enum enforced by backend)
  - `aadhaar_no`: string matching regex `[2-9][0-9]{11}` (12 digits starting with 2–9)
  - `pan_no`: string matching regex `[A-Z]{5}[0-9]{4}[A-Z]` (uppercase PAN)
- **Success Response (`200`):**
  ```json
  {
    "message": "Personal details saved",
    "updated_fields": ["personal_email", "phone_no", "gender"]
  }
  ```
  - Empty `updated_fields: []` is a valid `200` no-op if all sent fields were already populated or null.

---

### 3.3 Get Academic Details
`GET /api/biodata/academic/` — **Student**

- **Request Body:** None.
- **Success Response (`200`):**
  ```json
  {
    "program_id": 14,
    "admission_year": 2024,
    "graduation_year": 2028,
    "cgpa": null,
    "active_backlogs": 0,
    "total_backlogs": 0,
    "lateral_entry": false,
    "education_gap_years": 0,
    "profile_verified": 0,
    "verified_at": null,
    "degree_id": 2,
    "degree_code": "BTECH",
    "degree_name": "Bachelor of Technology",
    "specialization": "CSE",
    "mode": "REGULAR",
    "reg_no": "2427030001",
    "semester_results": [
      {"semester": 1, "sgpa": "9.33"},
      {"semester": 2, "sgpa": "9.01"}
    ]
  }
  ```
  - Note: Unlike the older reference PDF, `course_name` is **not** in the returned keys of `get_academic_details` (actual keys come from `ACADEMIC_FIELDS` + `degree_id`, `degree_code`, `degree_name`, `specialization`, `mode`, `reg_no`, `semester_results`).
  - `profile_verified` is computed as: `int(academic.get("profile_verified") == 1 and academic.get("cgpa") is not None)` (`0` or `1`). It is **not** a boolean and does **not** mean documents are verified.
  - `semester_results` is ordered ascending by `semester`.

---

### 3.4 Save Missing Academic Details & Semester SGPAs
`POST /api/biodata/academic/` — **Student**

- **Student-Editable Academic Fields (fill-once when `NULL`):**
  - `program_id`: integer matching an active `Programs` row (`is_active=True`)
  - `admission_year`: integer `1900..2100`
  - `graduation_year`: integer `1900..2100`; if both `admission_year` and `graduation_year` are present and at least one was updated in this request, `graduation_year >= admission_year` is enforced
  - `lateral_entry`: strict JSON boolean (`true` or `false`, not `0`/`1`)
  - `education_gap_years`: integer `0..32767`
- **Server-Locked Fields (ignored if sent by student):** `cgpa`, `active_backlogs`, `total_backlogs`, `profile_verified`, `verified_at`.
- **`semester_results` Array (optional):**
  - Array of objects `{"semester": <int 1..32767>, "sgpa": <number 0..10, max 2 decimal places>}`.
  - Entries with `sgpa: null` (or missing `sgpa`) are skipped.
  - Existing non-null SGPAs for a semester are silently ignored (locked).
- **Important Backend Behavior (`calculate_cgpa`):**
  - Currently `calculate_cgpa()` in `biodata/services.py` is a `# TODO` stub returning `None`, and `save_academic_details()` explicitly preserves existing `cgpa` when `calculate_cgpa()` returns `None`.
- **Example Request:**
  ```json
  {
    "program_id": 14,
    "admission_year": 2024,
    "graduation_year": 2028,
    "semester_results": [
      {"semester": 1, "sgpa": 9.33}
    ]
  }
  ```
- **Success Response (`200`):**
  ```json
  {
    "message": "Academic details saved",
    "updated_fields": ["graduation_year"],
    "inserted_semesters": [1]
  }
  ```

---

### 3.5 List Other Qualifications
`GET /api/biodata/qualifications/` — **Student**

- **Request Body:** None.
- **Success Response (`200`):** Raw JSON array (not wrapped in an object), sorted by `passing_year` ascending (`null` last), then `qualification_id`:
  ```json
  [
    {
      "qualification_id": 15,
      "qualification_type": "CLASS_12",
      "qualification_title": "Senior Secondary",
      "institution_name": "Sample School",
      "board_or_university": "CBSE",
      "admission_year": 2022,
      "passing_year": 2024,
      "percentage": "93.50",
      "cgpa": null,
      "cgpa_scale": null,
      "verified": 0,
      "updated_at": "2027-01-10T06:30:00Z",
      "documents": [
        {
          "file_id": 105,
          "file_name": "marksheet.pdf",
          "file_type": "application/pdf",
          "file_size": 180000,
          "uploaded_at": "2027-01-10T06:30:00Z"
        }
      ]
    }
  ]
  ```

---

### 3.6 Create or Fill Qualification
`POST /api/biodata/qualifications/` — **Student**

- **Request Body (JSON):**
  - **Create mode** (omit `qualification_id`):
    - `qualification_type` (**required**): one of `"CLASS_10"`, `"CLASS_12"`, `"DIPLOMA"`, `"UG"`, `"PG"`, `"PHD"`, `"OTHER"`. Only one `"CLASS_10"` and one `"CLASS_12"` per student is allowed.
    - `file_ids` (**required on creation**): non-empty array of integer `file_id`s owned by the student (`Files.uploaded_by_student == reg_no`).
    - Optional scalar fields: `qualification_title` (`<=150`), `institution_name` (`<=200`), `board_or_university` (`<=200`), `admission_year` (`1900..2100`), `passing_year` (`1900..2100`, `>= admission_year`), `percentage` (`0..100`, <=2 decimals), `cgpa` (`0..999.99`, <=2 decimals), `cgpa_scale` (`0.01..999.99`, <=2 decimals, `cgpa <= cgpa_scale`).
  - **Fill/Attach mode** (provide `qualification_id`):
    - If `verified == 1`, returns `200` no-op: `{"message": "Qualification already verified", "qualification_id": 15, "updated_fields": [], "attached_files": []}`.
    - If `verified == 0`, fills only `NULL` scalar fields and attaches any new owned `file_ids`.
- **Important Caveat:** Unlike the older reference PDF, `OtherQualifications.post()` passes `request.data` straight to `save_qualification()` (JSON with `file_ids`), and there is **no multipart file upload endpoint** wired yet on `qualifications/` (see Section 3.11 & 10.4).
- **Success Response (`200`):**
  ```json
  {
    "message": "Qualification saved",
    "qualification_id": 15,
    "updated_fields": ["institution_name", "percentage", "passing_year"],
    "attached_files": [105]
  }
  ```

---

### 3.7 Delete Unverified Qualification
`DELETE /api/biodata/qualifications/?qualification_id={id}` — **Student**

- **Query Parameter:** `qualification_id` (positive integer).
- **Rules:** Only unverified (`verified == 0`) owned qualifications can be deleted; `verified == 1` returns `403` (`"Verified qualification cannot be deleted"`). Deletes `QualificationDocuments` mappings and the `StudentQualifications` row (master `Files` record remains).
- **Success Response (`200`):**
  ```json
  {
    "message": "Qualification deleted",
    "qualification_id": 15
  }
  ```

---

### 3.8 Master Degrees & Programs Lookups
- `GET /api/biodata/degrees/` — **Student**
  - Returns raw JSON array ordered by `level`, `degree_name`:
    ```json
    [
      {
        "degree_id": 2,
        "degree_code": "BTECH",
        "degree_name": "Bachelor of Technology",
        "level": "UG"
      }
    ]
    ```
- `GET /api/biodata/programs/?degree_id={id}` — **Student** (`degree_id` query param optional)
  - Returns raw JSON array of active programs ordered by `degree_name`, `specialization`:
    ```json
    [
      {
        "program_id": 14,
        "degree_id": 2,
        "specialization": "CSE",
        "mode": "REGULAR",
        "degree_code": "BTECH",
        "degree_name": "Bachelor of Technology"
      }
    ]
    ```
  - Note: `course_name` is not included in the returned `.values(...)` list in `biodata/services.py`; label programs using `degree_code` / `degree_name`, `specialization`, and `mode`.

---

### 3.9 List Resumes
`GET /api/biodata/resumes/` — **Student**

- **Success Response (`200`):** Raw JSON array ordered by `-file__uploaded_at`:
  ```json
  [
    {
      "file_id": 110,
      "file_name": "resume.pdf",
      "file_type": "application/pdf",
      "file_size": 220000,
      "uploaded_at": "2027-01-10T06:30:00Z"
    }
  ]
  ```

### 3.10 Attach / Delete Resumes
- `POST /api/biodata/resumes/` — **Student**
  - **Request Body:** `{"file_ids": [110]}` (non-empty array of owned `file_id`s).
  - **Success Response (`200`):**
    ```json
    {
      "message": "Resumes saved",
      "attached_files": [110]
    }
    ```
  - **Caveat:** Although `upload_resumes()` and `remove_resume_with_file()` exist in `biodata/services.py`, `Resumes.post()` and `Resumes.delete()` in `biodata/views.py` currently call `save_resume()` and `delete_resume()` (JSON `file_ids` linking / unlinking only).
- `DELETE /api/biodata/resumes/?file_id={id}` — **Student**
  - Removes the `StudentResumes` mapping for the student (returns `404` if not found).
  - **Success Response (`200`):**
    ```json
    {
      "message": "Resume deleted",
      "file_id": 110
    }
    ```

### 3.11 File Management Boundary (`utils/filemanager.py`)
`utils/filemanager.py` implements `upload_file`, `view_file`, `delete_file`, and `list_files` (PDFs only, `%PDF-` signature checked, max **5 MiB = `5 * 1024 * 1024` bytes**, Backblaze B2 presigned URLs expiring in 300s), **but no standalone HTTP URL/view is registered for them yet**. Frontend must not invent a `/files/` URL; treat PDF upload/preview UI as gated until those endpoints are wired.

---

## 4. Shared Job Configuration, Eligibility & Status Contract

Source: [tpo/services.py](file:///c:/Users/princ/OneDrive/Desktop/MUJ%20Atlantic/tpo/services.py), [placements/services.py](file:///c:/Users/princ/OneDrive/Desktop/MUJ%20Atlantic/placements/services.py).

### 4.1 Job Posting Schema

| Field | Type & Rules |
| :--- | :--- |
| `company_name` | Required non-empty string, trimmed, `<= 255` chars. |
| `job_title` | Required non-empty string, trimmed, `<= 255` chars. |
| `job_description` | Nullable string. Render safely (escape HTML / treat as plain text). |
| `ctc` | Nullable INR decimal/number, `>= 0` and `< 10,000,000,000`, `<= 2` decimal places. **Required `> 0`** when `status == "PUBLISHED"` and `eligibility_criteria.placement_rule.type` is `PACKAGE_MULTIPLIER`, `PACKAGE_INCREMENT`, or `MINIMUM_PACKAGE`. |
| `job_details` | JSON object (free-form metadata such as `location`, `employment_type`, `skills`, `bond`, `notes`). Render known + unknown keys gracefully. |
| `eligibility_criteria` | JSON object using only whitelisted keys (see 4.2). `{}` = open to all students. |
| `application_fields` | Ordered array of field definitions (see 4.4). Frozen once published (later additions use `POST /api/tpo/jobs/{job_id}/updates/`). |
| `recruitment_timeline` | Ordered array of `{round_id, name, date?}` (see 4.5). |
| `opens_at`, `closes_at` | ISO 8601 timestamps. When `PUBLISHED`, both are required, `closes_at > opens_at`, and `closes_at > now`. |
| `edit_allowed`, `edit_closes_at` | `edit_allowed` defaults to `false`. `edit_closes_at` defaults to `closes_at`. If `edit_allowed == true` on non-DRAFT job, `edit_closes_at` is required (and must be future when newly enabled/changed). |
| `status` | `"DRAFT"`, `"PUBLISHED"`, `"CLOSED"`, `"COMPLETED"`. |
| `updates` | Server-managed array of `{update_id, created_at, fields}`. |

### 4.2 Eligibility Criteria Whitelist (`eligibility_criteria`)

All configured criteria are **ANDed** together. Unknown keys are rejected with `400`.

| Key | Accepted Value & Evaluation Rule |
| :--- | :--- |
| `graduation_batches` | Non-empty unique array of integers (`2000..2100`). Student `graduation_year` must be in list. |
| `eligible_degrees` | Non-empty unique array of existing `degree_id` integers. Student's program's `degree_id` must be in list. |
| `eligible_programs` | Non-empty unique array of existing `program_id` integers. Student's `program_id` must be in list. |
| `min_cgpa` | Number `0..10`. Requires non-null `academic.cgpa >= min_cgpa`. |
| `min_10th_percentage` | Number `0..100`. Requires `CLASS_10` qualification with `percentage >= value`. |
| `min_12th_percentage` | Number `0..100`. Requires `CLASS_12` qualification with `percentage >= value`. |
| `min_diploma_percentage` | Number `0..100`. Requires `DIPLOMA` qualification with `percentage >= value`, **unless** `academic.lateral_entry == False` and student has no `DIPLOMA` row (skipped for non-lateral students). |
| `max_active_backlogs` | Integer `>= 0`. Requires `academic.active_backlogs <= value`. |
| `max_total_backlogs` | Integer `>= 0`. Requires `academic.total_backlogs <= value`. |
| `max_education_gap_years` | Integer `>= 0`. Requires `academic.education_gap_years <= value`. |
| `allow_lateral_entry` | Strict boolean. If `false`, disallows `lateral_entry=True` or missing `lateral_entry`. |
| `allow_placed_students` | Strict boolean. **Mutually exclusive with `placement_rule`.** If `false`, disallows students with any row in `student_placements`. |
| `placement_rule` | Object `{"type": "...", "value"?: ...}` (see 4.3). **Mutually exclusive with `allow_placed_students`.** |

*(Note: `profile_verified` is not part of `eligibility_criteria`.)*

### 4.3 Dream / Super-Dream Placement Rules (`placement_rule`)

Evaluated **only if the student already has at least one confirmed record in `student_placements`**. Compares `job.ctc` against the student's **highest confirmed `StudentPlacements.ctc`**.

| `placement_rule.type` | `value` Requirement | Rule for Already-Placed Student |
| :--- | :--- | :--- |
| `UNPLACED_ONLY` | Must be omitted | Ineligible (`"Only unplaced students are eligible"`). |
| `ALLOW_ALL` | Must be omitted | Always eligible (with respect to placement status). |
| `PACKAGE_MULTIPLIER` | Number `>= 1` | Requires `job.ctc >= highest_confirmed_ctc * value`. |
| `PACKAGE_INCREMENT` | Number `>= 0` (INR) | Requires `job.ctc >= highest_confirmed_ctc + value`. |
| `MINIMUM_PACKAGE` | Number `>= 0` (INR) | Requires `job.ctc >= value`. |

### 4.4 Dynamic Application Field Definitions (`application_fields` & `updates[].fields`)

Each field object in the array has:

| Property | Rule |
| :--- | :--- |
| `id` | Required unique identifier across original + all updates, matching `[a-zA-Z_][a-zA-Z0-9_]*`. **Always key answers by `id`, never `label`.** |
| `label` | Required non-empty string shown to users and used as column headers in `JobApplicants`. |
| `source` | `"biodata"` or `"custom"` (defaults to `"custom"`). |
| `field` | Required when `source == "biodata"`. Must be in the **22-field allowlist** below. |
| `type` | Required when `source == "custom"`. For `"biodata"`, backend infers `type`. |
| `required` | Strict boolean (defaults to `false`). |
| `options` | Required non-empty array of unique strings (case-insensitive unique at creation; case-sensitive exact match at submission) when `type` is `"select"`, `"multiselect"`, or `"radio"`. |

**Biodata Field Allowlist (`BIODATA_FIELDS` — 22 fields):**  
`reg_no`, `name`, `email`, `personal_email`, `phone_no`, `whatsapp_no`, `date_of_birth`, `gender`, `program_id`, `degree_id`, `degree_name`, `degree_code`, `specialization`, `mode`, `admission_year`, `graduation_year`, `cgpa`, `active_backlogs`, `total_backlogs`, `lateral_entry`, `education_gap_years`, `profile_verified`.  
*(Custom fields cannot use any of these 22 names as their `id`. Aadhaar, PAN, and password are excluded.)*

**Supported Field Types & JSON Answer Types:**

| `type` | Expected JSON Value in `answers[id]` |
| :--- | :--- |
| `text`, `textarea`, `tel` | String (trimmed on save; whitespace-only counts as missing). |
| `number` | JSON `int` or finite `float` (not string, not boolean). |
| `email` | Valid email string. |
| `url` | Valid `http` or `https` URL string. |
| `date` | `YYYY-MM-DD` string. |
| `select`, `radio` | Exact string matching one item in `options`. |
| `multiselect` | Array of distinct strings, each in `options`. |
| `checkbox`, `boolean` | Strict JSON boolean `true` or `false` (not `0`/`1` or string). |

**Authoritative Biodata Override Rule:**
- When `source == "biodata"` and the student's DB value is non-missing, the form endpoint marks `readonly: true` with the DB value, and submission (`POST`/`PATCH`) **overwrites** any client-supplied value with the DB value.
- If the DB value is missing (except `profile_verified`, which is **always** `readonly: true` and cannot be self-declared), the student can supply a job-only answer without mutating their biodata table.

### 4.5 Recruitment Timeline & Status Enums

- **`recruitment_timeline`:** Array of `{"round_id": <int >= 1>, "name": "<non-empty str>", "date"?: "<ISO date or datetime>"}`. Order in this array defines round progression (`round_ids[0] -> round_ids[1] -> ...`). Rounds already referenced by any applicant (`current_round` or `status_history`) cannot be removed.
- **Job Statuses (`JobPostings.status`):**
  - `DRAFT` -> hidden from students; editable & deletable (if 0 applications).
  - `PUBLISHED` -> visible to students; open for applications when `opens_at <= now < closes_at`.
  - `CLOSED` -> visible to students; new applications blocked; TPO can still shortlist/select/confirm placements or enable editing; can reopen to `PUBLISHED` with a newer future `closes_at` or move to `COMPLETED`.
  - `COMPLETED` -> terminal state; `edit_allowed` forced `false`; read-only history.
- **Application Statuses (`JobApplications.status`):**
  - `APPLIED` -> initial submission (`current_round = null`).
  - `SHORTLISTED` -> shortlisted into a specific `round_id`.
  - `REJECTED` -> rejected at `APPLIED` (`current_round = null`) or from a round (`current_round = source_round`).
  - `WITHDRAWN` -> student withdrew before placement/completion; terminal, cannot re-apply.
  - `SELECTED` -> final selection (not yet placed in `student_placements`).
  - `PLACED` -> TPO confirmed placement via `PlacementResults` POST (creates `StudentPlacements` row).
  - `OFFER_DECLINED` -> TPO marked a `SELECTED` student as declining the offer.

---

## 5. Student Placement & Application APIs

Source: [placements/views.py](file:///c:/Users/princ/OneDrive/Desktop/MUJ%20Atlantic/placements/views.py), [placements/services.py](file:///c:/Users/princ/OneDrive/Desktop/MUJ%20Atlantic/placements/services.py), [placements/urls.py](file:///c:/Users/princ/OneDrive/Desktop/MUJ%20Atlantic/placements/urls.py).

### 5.1 List All Visible Jobs
`GET /api/placement/jobs/` — **Student**

- **Returns:** All `PUBLISHED`, `CLOSED`, and `COMPLETED` jobs (ordered newest first). Does **not** evaluate per-student eligibility or return `application_fields`.
- **Success Response (`200`):**
  ```json
  {
    "total_jobs": 1,
    "jobs": [
      {
        "job_id": 42,
        "company_name": "Example Technologies",
        "job_title": "Software Engineer Intern",
        "job_description": "Build backend services.",
        "ctc": "1200000.00",
        "job_details": {"location": "Jaipur", "employment_type": "Internship"},
        "eligibility_criteria": {"min_cgpa": 7.5},
        "recruitment_timeline": [
          {"round_id": 10, "name": "DSA assessment", "date": "2027-01-22"}
        ],
        "updates": [],
        "opens_at": "2027-01-10T12:00:00+05:30",
        "closes_at": "2027-01-20T23:59:00+05:30",
        "status": "PUBLISHED",
        "created_at": "2027-01-01T10:30:00Z",
        "updated_at": "2027-01-01T10:30:00Z",
        "is_application_open": true,
        "edit_allowed": false,
        "edit_closes_at": "2027-01-20T23:59:00+05:30",
        "edit_window_open": false
      }
    ]
  }
  ```

### 5.2 Load Dynamic Application Form (Eligibility Check)
`GET /api/placement/jobs/{job_id}/apply/` — **Student**

- **Behavior:** Evaluates eligibility first. If ineligible, returns `403` with `{"message": "You are not eligible for this job", "reasons": [...]}`. If eligible, returns all fields (`application_fields` + any `updates[].fields`), prefilled with authoritative biodata (or historical saved answers if already applied, all `readonly: true` on this endpoint).
- **Success Response (`200`):**
  ```json
  {
    "job_id": 42,
    "company_name": "Example Technologies",
    "job_title": "Software Engineer Intern",
    "is_eligible": true,
    "is_application_open": true,
    "already_applied": false,
    "application_status": null,
    "can_apply": true,
    "application_fields": [
      {
        "id": "student_name",
        "label": "Full name",
        "source": "biodata",
        "field": "name",
        "required": true,
        "type": "text",
        "value": "Sample Student",
        "readonly": true
      },
      {
        "id": "preferred_location",
        "label": "Preferred location",
        "source": "custom",
        "type": "select",
        "options": ["Jaipur", "Bengaluru"],
        "required": true,
        "value": null,
        "readonly": false
      }
    ],
    "edit_allowed": false,
    "edit_closes_at": "2027-01-20T23:59:00+05:30",
    "can_edit": false
  }
  ```

### 5.3 Submit Initial Application
`POST /api/placement/jobs/{job_id}/apply/` — **Student**

- **Request Body:**
  ```json
  {
    "answers": {
      "preferred_location": "Jaipur",
      "portfolio": "https://example.invalid/work"
    }
  }
  ```
- **Behavior:** Locks job, rechecks eligibility (`403`), checks `is_application_open` (`400`), rejects duplicate `(job_id, reg_no)` including `WITHDRAWN` (`400`), forces authoritative biodata values, validates all original + existing update fields, sets `completed_updates` to all existing `update_id`s, and creates `JobApplications` row with `status="APPLIED"`.
- **Success Response (`201`):**
  ```json
  {
    "message": "Application submitted successfully",
    "application_id": 501,
    "job_id": 42,
    "status": "APPLIED",
    "applied_at": "2027-01-10T06:30:00Z"
  }
  ```

### 5.4 List My Applications
`GET /api/placement/applications/` — **Student**

- **Success Response (`200`):** Ordered newest `applied_at` first:
  ```json
  {
    "total_applications": 1,
    "applications": [
      {
        "application_id": 501,
        "job_id": 42,
        "company_name": "Example Technologies",
        "job_title": "Software Engineer Intern",
        "ctc": "1200000.00",
        "job_status": "PUBLISHED",
        "status": "SHORTLISTED",
        "current_round": {"round_id": 10, "name": "DSA assessment", "date": "2027-01-22"},
        "current_round_id": 10,
        "applied_at": "2027-01-10T06:30:00Z",
        "updated_at": "2027-01-10T06:30:00Z",
        "withdrawn_at": null,
        "edit_allowed": true,
        "edit_closes_at": "2027-01-20T23:59:00+05:30",
        "can_edit": true,
        "can_withdraw": true,
        "pending_updates_count": 1
      }
    ]
  }
  ```
- **UI Rule:** Always drive Edit/Withdraw button visibility from `can_edit` and `can_withdraw`, never from `status` alone.

### 5.5 Get Application Details
`GET /api/placement/applications/{job_id}/` — **Student**

- **Returns (`200`):** All summary keys from 5.4 **plus**:
  - `job_description`, `job_details`, `recruitment_timeline`
  - `answers` (saved snapshot object)
  - `status_history` (`[{status, round_id, timestamp, performed_by, performed_by_role}]`)
  - `completed_updates` (array of completed `update_id`s)
  - `application_fields` (only fields from original + `completed_updates`, with `readonly` based on `can_edit` and biodata lock).

### 5.6 Edit or Withdraw Application
`PATCH /api/placement/applications/{job_id}/` — **Student**

- **Action 1 — Edit Answers** (exact keys `{"action", "answers"}` only):
  ```json
  {"action": "EDIT", "answers": {"preferred_location": "Bengaluru"}}
  ```
  - Allowed only when `job.edit_allowed == true`, `now < job.edit_closes_at`, `job.status in ("PUBLISHED", "CLOSED")`, and `application.status in ("APPLIED", "SHORTLISTED", "SELECTED")`.
  - Unknown keys in `answers` are rejected (`400`). Partial updates allowed; omitted keys retain previous answers; existing biodata cannot be overridden.
  - **Response (`200`):** `{"message": "Application updated successfully", "application_id": 501, "answers": {...}, "updated_at": "..."}`.
- **Action 2 — Withdraw Application** (exact key `{"action": "WITHDRAW"}` only):
  - Allowed when `application.status in ("APPLIED", "SHORTLISTED", "SELECTED")` and `job.status in ("PUBLISHED", "CLOSED")` (independent of `edit_allowed`).
  - **Irreversible.** Sets `status="WITHDRAWN"`, `withdrawn_at=now`, appends `status_history`. Student cannot re-apply.
  - **Response (`200`):** `{"message": "Application withdrawn successfully", "application_id": 501, "status": "WITHDRAWN"}`.

### 5.7 Get & Submit Pending Additional Information Updates
- `GET /api/placement/applications/{job_id}/updates/` — **Student**
  - Returns pending `updates` for owned applications in `APPLIED`, `SHORTLISTED`, `SELECTED`, `PLACED` on `PUBLISHED`/`CLOSED` jobs:
    ```json
    {
      "job_id": 42,
      "application_id": 501,
      "total_pending_updates": 1,
      "updates": [
        {
          "update_id": 1,
          "created_at": "2027-01-10T06:30:00Z",
          "fields": [
            {
              "id": "github",
              "label": "GitHub profile",
              "source": "custom",
              "type": "url",
              "required": true,
              "value": null,
              "readonly": false
            }
          ]
        }
      ]
    }
    ```
- `POST /api/placement/applications/{job_id}/updates/` — **Student**
  - **Request Body** (exact keys `{"update_id", "answers"}` only):
    ```json
    {"update_id": 1, "answers": {"github": "https://github.com/example"}}
    ```
  - Does **not** depend on `edit_allowed` (it collects new requested fields). Merges answers into `application.answers`, appends `update_id` to `completed_updates`, prevents resubmission.
  - **Success Response (`200`):**
    ```json
    {
      "message": "Additional information submitted successfully",
      "application_id": 501,
      "update_id": 1,
      "completed_updates": [1],
      "pending_updates_count": 0
    }
    ```

### 5.8 Confirmed Placements
`GET /api/placement/my-placements/` — **Student**

- **Success Response (`200`):**
  ```json
  {
    "is_placed": true,
    "total_placements": 1,
    "highest_ctc": "1200000.00",
    "placements": [
      {
        "placement_id": 77,
        "job_id": 42,
        "company_name": "Example Technologies",
        "job_title": "Software Engineer Intern",
        "ctc": "1200000.00",
        "stipend": "50000.00",
        "placement_details": {"offer_type": "Internship"},
        "placed_at": "2027-01-10T06:30:00Z"
      }
    ]
  }
  ```
  - When unplaced: `is_placed: false`, `total_placements: 0`, `highest_ctc: null`, `placements: []`.

---

## 6. TPO Recruitment & Placement Management APIs

Source: [tpo/views.py](file:///c:/Users/princ/OneDrive/Desktop/MUJ%20Atlantic/tpo/views.py), [tpo/services.py](file:///c:/Users/princ/OneDrive/Desktop/MUJ%20Atlantic/tpo/services.py), [tpo/urls.py](file:///c:/Users/princ/OneDrive/Desktop/MUJ%20Atlantic/tpo/urls.py).

### 6.1 Create Job Posting
`POST /api/tpo/jobs/create/` — **TPO Admin**

- **Request Body:** `company_name` (required), `job_title` (required), optional `job_description`, `ctc`, `job_details` (`{}`), `eligibility_criteria` (`{}`), `application_fields` (`[]`), `recruitment_timeline` (`[]`), `opens_at`, `closes_at`, `edit_allowed` (`false`), `edit_closes_at`, `status` (`"DRAFT"` default or `"PUBLISHED"`).
- **Success Response (`201`):**
  ```json
  {
    "message": "Job posting created successfully",
    "job_id": 42,
    "status": "DRAFT",
    "edit_allowed": false,
    "edit_closes_at": null,
    "edit_window_open": false
  }
  ```
  - Publishing directly creates an automatic `NOTIFICATION` row (`{"all": true}`).

### 6.2 List All TPO Job Postings
`GET /api/tpo/jobs/` — **TPO Admin**

- **Success Response (`200`):** Ordered `-created_at, -job_id`:
  ```json
  {
    "total_jobs": 1,
    "jobs": [
      {
        "job_id": 42,
        "job_title": "Software Engineer Intern",
        "company_name": "Example Technologies",
        "created_by": "Sample TPO Admin",
        "status": "PUBLISHED",
        "created_at": "2027-01-01T10:30:00Z",
        "total_applications": 18,
        "edit_allowed": false,
        "edit_closes_at": "2027-01-20T23:59:00+05:30",
        "edit_window_open": false
      }
    ]
  }
  ```
  - `total_applications` counts all application rows (including rejected/withdrawn).

### 6.3 Get Full Job Details
`GET /api/tpo/jobs/{job_id}/manage/` — **TPO Admin**

- **Success Response (`200`):** Returns every concrete column of `JobPostings` (`job_id`, `company_name`, `job_title`, `job_description`, `ctc`, `job_details`, `eligibility_criteria`, `application_fields`, `recruitment_timeline`, `updates`, `opens_at`, `closes_at`, `status`, `created_by_id`, `created_at`, `updated_at`, `edit_opens_at`, `edit_closes_at`, `edit_allowed`) plus `edit_window_open`.

### 6.4 Manage / Transition Job
`PATCH /api/tpo/jobs/{job_id}/manage/` — **TPO Admin**

- **Allowed Editable Keys:** `company_name`, `job_title`, `job_description`, `ctc`, `job_details`, `eligibility_criteria`, `application_fields`, `recruitment_timeline`, `opens_at`, `closes_at`, `edit_allowed`, `edit_closes_at`, `status`.
- **Allowed Status Transitions:**
  - `DRAFT` -> `DRAFT` | `PUBLISHED`
  - `PUBLISHED` -> `PUBLISHED` | `CLOSED`
  - `CLOSED` -> `CLOSED` | `PUBLISHED` (must pass a newer future `closes_at` > previous `closes_at`) | `COMPLETED` (forces `edit_allowed = false`)
  - `COMPLETED` -> `COMPLETED`
- **Rules:**
  - `application_fields` cannot be changed once `old_status != "DRAFT"` (use `POST /api/tpo/jobs/{job_id}/updates/` instead).
  - Rounds in `recruitment_timeline` already referenced by applicants cannot be removed.
  - Changes to JSON fields replace the entire field value—frontend must send the full updated object/array.
- **Success Response (`200`):**
  ```json
  {
    "message": "Job updated successfully",
    "job_id": 42,
    "status": "PUBLISHED",
    "updated_at": "2027-01-10T06:30:00Z",
    "edit_allowed": false,
    "edit_closes_at": "2027-01-20T23:59:00+05:30",
    "edit_window_open": false
  }
  ```

### 6.5 Delete Draft Job
`DELETE /api/tpo/jobs/{job_id}/manage/` — **TPO Admin**

- Allowed only when `status == "DRAFT"` and zero applications exist (`400` otherwise).
- **Success Response (`200`):** `{"message": "Draft job deleted successfully"}`.

### 6.6 List Job Applicants (Spreadsheet-Ready Grid)
`GET /api/tpo/jobs/{job_id}/applicants/` — **TPO Admin**

- **Optional Query Parameters:**
  - `reg_no` (exact match)
  - `round_id` (integer `round_id` from `recruitment_timeline`)
  - `status` (`APPLIED`, `SHORTLISTED`, `REJECTED`, `WITHDRAWN`, `SELECTED`, `PLACED`, `OFFER_DECLINED`)
- **Success Response (`200`):**
  ```json
  {
    "job_id": 42,
    "company_name": "Example Technologies",
    "job_title": "Software Engineer Intern",
    "total_applications": 1,
    "columns": [
      {"key": "application_id", "label": "Application ID"},
      {"key": "reg_no", "label": "Registration Number"},
      {"key": "name", "label": "Student Name"},
      {"key": "status", "label": "Status"},
      {"key": "current_round", "label": "Current Round"},
      {"key": "applied_at", "label": "Applied At"},
      {"key": "edit_allowed", "label": "Editing Allowed"},
      {"key": "answer_student_name", "label": "Full name"},
      {"key": "answer_cgpa", "label": "CGPA"}
    ],
    "rows": [
      {
        "application_id": 501,
        "reg_no": "2427030001",
        "name": "Sample Student",
        "status": "SHORTLISTED",
        "current_round": "DSA assessment",
        "applied_at": "2027-01-10T06:30:00Z",
        "edit_allowed": false,
        "answer_student_name": "Sample Student",
        "answer_cgpa": "9.17"
      }
    ]
  }
  ```
  - Note: `current_round` in `rows` is the **round name string** (or `null`), while filtering uses numeric `round_id`.
  - Dynamic answer columns use key `answer_<field_id>` and preserve historical answers even if a field is later removed.
  - Export this `columns`/`rows` directly to Excel client-side (keeping `reg_no` as text and escaping formula prefixes `=`, `+`, `-`, `@`).

### 6.7 Publish Round Shortlist, Rejections, Final Selection & Offer Declines
`PATCH /api/tpo/jobs/{job_id}/applicants/` — **TPO Admin** (job must be `PUBLISHED` or `CLOSED`)

#### Mode A — Stage Progression (`SHORTLISTED`, `REJECTED`, `SELECTED`)
- **Request Body:**
  ```json
  {
    "reg_nos": ["2427030001"],
    "status": "SHORTLISTED",
    "round_id": 10,
    "reject_remaining": true
  }
  ```
- **Stage Rules:**
  - `SHORTLISTED` for `timeline[0].round_id`: pulls from `status="APPLIED", current_round=None`.
  - `SHORTLISTED` for `timeline[i].round_id` (`i > 0`): pulls from `status="SHORTLISTED", current_round=timeline[i-1].round_id`.
  - `REJECTED`: if `round_id` is omitted/`null`, rejects from `APPLIED`; if `round_id` is given, rejects from `SHORTLISTED` at that `round_id`. `reject_remaining` must be `false`/omitted.
  - `SELECTED`: if `timeline` is non-empty, pulls from `SHORTLISTED` at `timeline[-1].round_id` (and if `round_id` is sent, it must equal `timeline[-1].round_id`); if `timeline` is empty, pulls from `APPLIED` (`round_id` must be omitted/`null`).
  - `reject_remaining: true` rejects **only** remaining candidates in that exact source stage—not other stages.
  - **All-or-nothing validation:** If any `reg_no` is not in the required source stage, the entire call fails with `400`:
    ```json
    {
      "message": "Some students do not belong to the required recruitment stage",
      "invalid_reg_nos": ["2427030099"]
    }
    ```
  - **Do not send `PLACED` here** (use `POST /api/tpo/jobs/{job_id}/placements/`).
- **Success Response (`200`):**
  ```json
  {
    "message": "Recruitment results published successfully",
    "job_id": 42,
    "status": "SHORTLISTED",
    "round_id": 10,
    "round_name": "DSA assessment",
    "updated_count": 1,
    "rejected_remaining_count": 1,
    "updated_students": ["2427030001"],
    "rejected_students": ["2427030002"]
  }
  ```

#### Mode B — Record Offer Declined (`OFFER_DECLINED`)
- **Request Body** (exact keys `{"reg_nos", "status"}` only; no `round_id` or `reject_remaining`):
  ```json
  {
    "reg_nos": ["2427030001"],
    "status": "OFFER_DECLINED"
  }
  ```
- Only `SELECTED` applicants on `PUBLISHED`/`CLOSED` jobs can be marked `OFFER_DECLINED`. No duplicate `reg_nos` allowed.
- **Success Response (`200`):**
  ```json
  {
    "job_id": 42,
    "updated_count": 1,
    "updated_students": ["2427030001"]
  }
  ```

### 6.8 Request Additional Information on a Published/Closed Job
`POST /api/tpo/jobs/{job_id}/updates/` — **TPO Admin** (job must be `PUBLISHED` or `CLOSED`)

- **Request Body** (exact key `{"fields"}`):
  ```json
  {
    "fields": [
      {
        "id": "github",
        "label": "GitHub profile",
        "source": "custom",
        "type": "url",
        "required": true
      }
    ]
  }
  ```
- Field IDs must be unique across original `application_fields` and all prior updates.
- **Success Response (`201`):**
  ```json
  {
    "update_id": 1,
    "created_at": "2027-01-10T06:30:00Z",
    "fields": [
      {
        "id": "github",
        "label": "GitHub profile",
        "source": "custom",
        "type": "url",
        "required": true
      }
    ]
  }
  ```

### 6.9 Confirm & Read Job Placements
- `POST /api/tpo/jobs/{job_id}/placements/` — **TPO Admin** (job must be `PUBLISHED` or `CLOSED`)
  - **Request Body** (exact key `{"placements"}`):
    ```json
    {
      "placements": [
        {
          "reg_no": "2427030001",
          "ctc": 1200000,
          "stipend": 50000,
          "placement_details": {"offer_type": "Internship", "joining_date": "2027-06-01"}
        }
      ]
    }
    ```
  - Every `reg_no` must be unique and currently in `SELECTED` status (and not already in `student_placements` for this job).
  - `ctc` defaults to `job.ctc` if omitted (can be `null` explicitly); `stipend` optional; `placement_details` optional `{}`.
  - Atomically inserts `StudentPlacements`, updates `JobApplications.status` to `"PLACED"`, appends `status_history`, and writes student `NOTIFICATION` records.
  - **Success Response (`201`):**
    ```json
    {
      "job_id": 42,
      "confirmed_count": 1,
      "confirmed_students": ["2427030001"]
    }
    ```
- `GET /api/tpo/jobs/{job_id}/placements/` — **TPO Admin**
  - **Success Response (`200`):**
    ```json
    {
      "job_id": 42,
      "total_placements": 1,
      "rows": [
        {
          "placement_id": 77,
          "reg_no": "2427030001",
          "job_id": 42,
          "ctc": "1200000.00",
          "stipend": "50000.00",
          "placement_details": {"offer_type": "Internship"},
          "placed_at": "2027-01-10T06:30:00Z",
          "updated_at": "2027-01-10T06:30:00Z",
          "name": "Sample Student"
        }
      ]
    }
    ```

---

## 7. Profile Corrections & CGPA Verification APIs

Source: [biodata/views.py](file:///c:/Users/princ/OneDrive/Desktop/MUJ%20Atlantic/biodata/views.py#L277-L301), [tpo/views.py](file:///c:/Users/princ/OneDrive/Desktop/MUJ%20Atlantic/tpo/views.py#L135-L170), [utils/profile_corrections.py](file:///c:/Users/princ/OneDrive/Desktop/MUJ%20Atlantic/utils/profile_corrections.py).

**Core Principle:** Student correction requests **never** mutate biodata. Only TPO Admin `PATCH /api/tpo/students/{reg_no}/profile/` mutates locked fields, verifies CGPA, and resolves/rejects requests.

### 7.1 Student: Create Correction Request
`POST /api/biodata/correction-requests/` — **Student**

- **Request Body** (allowed keys `{"reason", "changes"}`):
  ```json
  {
    "reason": "Official transcript has a different CGPA.",
    "changes": {
      "academic": {"cgpa": 9.35}
    }
  }
  ```
  - `reason`: required string, trimmed `1..2000` chars.
  - `changes`: optional object (defaults to `{}`) using the whitelisted sections in 7.4. Note: `qualifications` entries must reference existing `qualification_id`s owned by the student (`404` otherwise).
- **Success Response (`201`):**
  ```json
  {
    "request_id": 17,
    "status": "PENDING",
    "created_at": "2027-01-10T06:30:00Z"
  }
  ```

### 7.2 Student: List Own Correction Requests
`GET /api/biodata/correction-requests/` — **Student**

- **Optional Query Params:** `status` (`PENDING`, `RESOLVED`, `REJECTED`), `request_id` (int `>= 1`), `limit` (`1..200`, default `50`), `offset` (`>= 0`, default `0`).
- **Success Response (`200`):** Ordered `-created_at, -request_id`:
  ```json
  {
    "count": 1,
    "limit": 50,
    "offset": 0,
    "requests": [
      {
        "request_id": 17,
        "reg_no": "2427030001",
        "reason": "Official transcript has a different CGPA.",
        "requested_changes": {"academic": {"cgpa": "9.35"}},
        "status": "PENDING",
        "created_at": "2027-01-10T06:30:00Z",
        "resolved_at": null,
        "resolved_by": null,
        "remark": null,
        "resolution": {}
      }
    ]
  }
  ```

### 7.3 TPO: List Correction Requests & Read Student Profile
- `GET /api/tpo/correction-requests/` — **TPO Admin**
  - Optional Query Params: `reg_no` (10-digit string), `status` (`PENDING`/`RESOLVED`/`REJECTED`), `request_id`, `limit` (`1..200`, default `50`), `offset` (`>= 0`, default `0`).
  - Returns identical pagination/row structure as 7.2.
- `GET /api/tpo/students/{reg_no}/profile/` — **TPO Admin**
  - **Success Response (`200`):**
    ```json
    {
      "reg_no": "2427030001",
      "email": "sample.2427030001@muj.manipal.edu",
      "personal": {
        "name": "Sample Student",
        "personal_email": "student@example.invalid",
        "phone_no": "9876543210",
        "whatsapp_no": null,
        "date_of_birth": "2005-08-16",
        "gender": "Female"
      },
      "academic": { "...": "full get_academic_details() object from 3.3" },
      "qualifications": [
        {
          "qualification_id": 15,
          "qualification_type": "CLASS_12",
          "verified": 0,
          "qualification_title": "Senior Secondary",
          "institution_name": "Sample School",
          "board_or_university": "CBSE",
          "admission_year": 2022,
          "passing_year": 2024,
          "percentage": "93.50",
          "cgpa": null,
          "cgpa_scale": null
        }
      ]
    }
    ```
  - Excludes `aadhaar_no`, `pan_no`, passwords, and document file URLs.

### 7.4 Whitelisted `changes` Schema (`utils/profile_corrections.py`)

| Section | Allowed Keys & Rules |
| :--- | :--- |
| `personal` | `name`, `personal_email`, `phone_no`, `whatsapp_no`, `date_of_birth`, `gender`. All nullable (`null` clears the field when TPO applies). |
| `academic` | `program_id` (nullable), `admission_year` (nullable), `graduation_year` (nullable), `cgpa` (nullable, `0..10`), `active_backlogs` (non-null int), `total_backlogs` (non-null int), `lateral_entry` (non-null bool), `education_gap_years` (non-null int `0..32767`). Enforces `graduation_year >= admission_year` and `active_backlogs <= total_backlogs`. |
| `semester_results` | Array (max 20) of `{"semester": <int 1..32767>, "sgpa": <number 0..10 or null>}`; unique semesters. **Warning:** see Section 10.2 regarding `cgpa` when updating `semester_results` without explicit `cgpa`. |
| `qualifications` | Array (max 30) of `{"qualification_id": <int>, ...}` with at least one editable scalar (`qualification_title`, `institution_name`, `board_or_university`, `admission_year`, `passing_year`, `percentage`, `cgpa`, `cgpa_scale`; all nullable). Any metadata change resets `verified = 0`. Cannot change `qualification_type`, `verified`, or files. |

### 7.5 TPO: Edit Profile, Verify CGPA, Resolve or Reject Request
`PATCH /api/tpo/students/{reg_no}/profile/` — **TPO Admin**

- **Allowed Top-Level Keys:** `changes`, `cgpa_verified` (strict boolean), `request_id` (int `>= 1`), `status` (`"RESOLVED"` or `"REJECTED"`), `remark` (string `1..2000`).
- **Four Supported Patterns:**
  1. **Resolve request with TPO edits + verification:**
     ```json
     {
       "request_id": 17,
       "status": "RESOLVED",
       "changes": {"academic": {"cgpa": 9.35, "active_backlogs": 0, "total_backlogs": 0}},
       "cgpa_verified": true,
       "remark": "Verified against official transcript."
     }
     ```
     *(Note: TPO must explicitly send `changes`; backend does NOT auto-copy `requested_changes`.)*
  2. **Reject request (no edits allowed):**
     ```json
     {
       "request_id": 17,
       "status": "REJECTED",
       "remark": "Existing academic records are correct."
     }
     ```
     - `remark` is **required** when `status == "REJECTED"`, and `changes` / `cgpa_verified` must **not** be sent (`400` otherwise).
  3. **Direct CGPA verification (without a request):**
     ```json
     {"cgpa_verified": true}
     ```
     - Requires `academic.cgpa` to be non-null (`400` otherwise). Passing `false` clears `profile_verified = 0` and `verified_at = null`. Modifying `cgpa` or `semester_results` without `cgpa_verified: true` also resets verification to `0`.
  4. **Direct TPO profile edit (without a request):**
     ```json
     {"changes": {"personal": {"phone_no": "9876543210"}}}
     ```
     *(Do not pass `status` when `request_id` is omitted.)*
- **Success Response (`200`):**
  ```json
  {
    "message": "Student profile request processed",
    "reg_no": "2427030001",
    "request_id": 17,
    "status": "RESOLVED",
    "academic_result": {
      "cgpa": "9.35",
      "profile_verified": 1,
      "verified_at": "2027-01-10T06:30:00Z"
    },
    "profile": { "...": "full GET profile shape from 7.3" }
  }
  ```
  - `academic_result` is `null` if no academic/semester/verification operation occurred or on `REJECTED`.

---

## 8. Dashboards, Reports & Announcements APIs

Source: [dash/views.py](file:///c:/Users/princ/OneDrive/Desktop/MUJ%20Atlantic/dash/views.py), [dash/services.py](file:///c:/Users/princ/OneDrive/Desktop/MUJ%20Atlantic/dash/services.py), [tpo/services.py](file:///c:/Users/princ/OneDrive/Desktop/MUJ%20Atlantic/tpo/services.py#L1724-L2172), [utils/notifications.py](file:///c:/Users/princ/OneDrive/Desktop/MUJ%20Atlantic/utils/notifications.py).

### 8.1 Student Dashboard
`GET /api/dash/student/` — **Student** (all timestamps computed in `Asia/Kolkata`)

- **Exact Response Schema (`200`):**
  ```json
  {
    "generated_at": "2027-01-10T12:00:00+05:30",
    "student_overview": {
      "reg_no": "2427030001",
      "name": "Sample Student",
      "email": "sample.2427030001@muj.manipal.edu",
      "degree_name": "Bachelor of Technology",
      "program_id": 14,
      "specialization": "CSE",
      "graduation_year": 2028,
      "cgpa": "9.17",
      "profile_completion": 84.62,
      "profile_verified": 1,
      "placement_status": "UNPLACED",
      "highest_ctc": null,
      "eligible_jobs": 3,
      "total_applications": 2,
      "active_applications": 1,
      "confirmed_offers": 0,
      "pending_updates_count": 1,
      "pending_actions_count": 2
    },
    "profile_completion": {
      "percentage": 84.62,
      "total_fields": 13,
      "completed_fields": 11,
      "missing_fields": ["personal_email", "cgpa"]
    },
    "verification": {
      "profile_verified": 1,
      "verified_at": "2027-01-05T10:00:00+05:30",
      "total_qualifications": 2,
      "verified_qualifications": 1,
      "unverified_qualifications": 1,
      "pending_documents": null,
      "rejected_documents": null
    },
    "academic_performance": {
      "cgpa": "9.17",
      "active_backlogs": 0,
      "total_backlogs": 0,
      "semesters_completed": 2,
      "semester_results": [{"semester": 1, "sgpa": "9.33"}, {"semester": 2, "sgpa": "9.01"}]
    },
    "job_statistics": {
      "total_visible_jobs": 5,
      "total_open_jobs": 4,
      "eligible_jobs": 3,
      "ineligible_jobs": 0,
      "already_applied_open_jobs": 1
    },
    "application_statistics": {
      "applied": 0,
      "shortlisted": 1,
      "rejected": 1,
      "withdrawn": 0,
      "selected": 0,
      "placed": 0,
      "offer_declined": 0,
      "total_applications": 2,
      "active_applications": 1
    },
    "placement_statistics": {
      "is_placed": false,
      "placement_status": "UNPLACED",
      "confirmed_offers": 0,
      "highest_ctc": null,
      "lowest_ctc": null,
      "average_ctc": null,
      "median_ctc": null,
      "total_packages": 0,
      "awaiting_placement_confirmation": 0
    },
    "recommended_jobs": [
      {
        "job_id": 42,
        "company_name": "Example Technologies",
        "job_title": "Software Engineer Intern",
        "ctc": "1200000.00",
        "job_details": {},
        "opens_at": "2027-01-10T12:00:00+05:30",
        "closes_at": "2027-01-20T23:59:00+05:30",
        "status": "PUBLISHED"
      }
    ],
    "upcoming_rounds": [
      {
        "job_id": 42,
        "application_id": 501,
        "company_name": "Example Technologies",
        "job_title": "Software Engineer Intern",
        "round_id": 10,
        "round_name": "DSA assessment",
        "date": "2027-01-22",
        "details": {"round_id": 10, "name": "DSA assessment", "date": "2027-01-22"}
      }
    ],
    "upcoming_deadlines": [
      {
        "job_id": 42,
        "company_name": "Example Technologies",
        "job_title": "Software Engineer Intern",
        "ctc": "1200000.00",
        "job_details": {},
        "opens_at": "2027-01-10T12:00:00+05:30",
        "closes_at": "2027-01-20T23:59:00+05:30",
        "status": "PUBLISHED",
        "seconds_remaining": 863940
      }
    ],
    "pending_updates_count": 1,
    "pending_updates": [
      {
        "job_id": 42,
        "application_id": 501,
        "company_name": "Example Technologies",
        "job_title": "Software Engineer Intern",
        "update_id": 1,
        "created_at": "2027-01-10T06:30:00Z",
        "pending_fields_count": 1,
        "fields": [{"id": "github", "label": "GitHub profile", "required": true}]
      }
    ],
    "editable_applications": [
      {
        "application_id": 501,
        "job_id": 42,
        "company_name": "Example Technologies",
        "job_title": "Software Engineer Intern",
        "status": "SHORTLISTED"
      }
    ],
    "pending_actions_count": 2,
    "pending_actions": [
      {"type": "INCOMPLETE_PROFILE", "title": "Complete your profile", "missing_fields": ["personal_email"]},
      {"type": "APPLICATION_UPDATE", "title": "Additional information required", "job_id": 42, "application_id": 501, "update_id": 1, "company_name": "Example Technologies", "pending_fields_count": 1},
      {"type": "APPLICATION_EDIT_ALLOWED", "title": "Application editing permitted", "job_id": 42, "application_id": 501, "company_name": "Example Technologies"}
    ],
    "recent_activity": [
      {
        "job_id": 42,
        "application_id": 501,
        "company_name": "Example Technologies",
        "job_title": "Software Engineer Intern",
        "status": "SHORTLISTED",
        "round_id": 10,
        "round_name": "DSA assessment",
        "timestamp": "2027-01-10T12:00:00+05:30"
      }
    ],
    "placement_offers": [
      {
        "placement_id": 77,
        "job_id": 42,
        "ctc": "1200000.00",
        "stipend": "50000.00",
        "placement_details": {},
        "placed_at": "2027-01-10T06:30:00Z",
        "company_name": "Example Technologies",
        "job_title": "Software Engineer Intern"
      }
    ],
    "announcements": []
  }
  ```
- **Caveats to Know on Student Dashboard:**
  - `announcements` is always `[]` (placeholder).
  - `verification.pending_documents` and `rejected_documents` are always `null`.
  - `editable_applications` checks legacy `application.edit_allowed` instead of `job.edit_allowed` (see Section 10.3). Use `GET /api/placement/applications/` (`can_edit`) as the source of truth for whether an application can be edited.
  - `profile_completion` evaluates 13 fields: `name`, `personal_email`, `phone_no`, `date_of_birth`, `gender`, `program_id`, `admission_year`, `graduation_year`, `cgpa`, `active_backlogs`, `total_backlogs`, `lateral_entry`, `education_gap_years`.

---

### 8.2 TPO Dashboard
`GET /api/dash/tpo/` — **TPO Admin** (all timestamps computed in `Asia/Kolkata`)

- **Optional Query Parameters:**
  - `batch` (positive integer -> filters `StudentAcademics.graduation_year`)
  - `degree_id` (positive integer)
  - `program_id` (positive integer)
  - `from_date` (`YYYY-MM-DD`)
  - `to_date` (`YYYY-MM-DD`, must be `>= from_date`)
- **Exact Response Schema (`200`):**
  ```json
  {
    "generated_at": "2027-01-10T12:00:00+05:30",
    "filters": {
      "batch": 2028,
      "degree_id": null,
      "program_id": null,
      "from_date": "2027-01-01",
      "to_date": "2027-03-31"
    },
    "students": {
      "total_registered": 400,
      "total_active_accounts": 398,
      "total_verified": 350,
      "total_unverified": 50,
      "total_placed": 120,
      "total_unplaced": 280,
      "placement_percentage": 30.0,
      "students_with_applications": 310,
      "students_placed_in_period": 45
    },
    "recruitment": {
      "total_jobs": 25,
      "draft_jobs": 3,
      "published_jobs": 10,
      "active_jobs": 6,
      "scheduled_jobs": 1,
      "expired_jobs": 3,
      "closed_jobs": 7,
      "completed_jobs": 5,
      "jobs_created_in_period": 8,
      "total_applications": 950,
      "applications_in_period": 300
    },
    "applications": {
      "applied": 200,
      "shortlisted": 180,
      "rejected": 400,
      "withdrawn": 30,
      "selected": 15,
      "placed": 120,
      "offer_declined": 5
    },
    "packages": {
      "highest_ctc": "4500000.00",
      "lowest_ctc": "400000.00",
      "average_ctc": "1125000.00",
      "median_ctc": "950000.00",
      "total_packages": 45
    },
    "verification": {
      "approved": 350,
      "unverified": 50,
      "pending": null,
      "rejected": null,
      "verification_percentage": 87.5
    },
    "department_wise": [
      {
        "program_id": 14,
        "degree_id": 2,
        "degree_name": "Bachelor of Technology",
        "specialization": "CSE",
        "total_students": 200,
        "placed_students": 80,
        "unplaced_students": 120,
        "placement_percentage": 40.0,
        "highest_ctc": "4500000.00",
        "lowest_ctc": "450000.00",
        "average_ctc": "1250000.00",
        "median_ctc": "1000000.00",
        "total_packages": 80
      }
    ],
    "monthly_placements": [
      {"month": "2027-01", "placed_students": 30, "confirmed_offers": 32}
    ],
    "package_distribution": [
      {"label": "Below 3 LPA", "minimum_ctc": 0, "maximum_ctc": 300000, "student_count": 0},
      {"label": "3 - 5 LPA", "minimum_ctc": 300000, "maximum_ctc": 500000, "student_count": 5},
      {"label": "5 - 8 LPA", "minimum_ctc": 500000, "maximum_ctc": 800000, "student_count": 12},
      {"label": "8 - 12 LPA", "minimum_ctc": 800000, "maximum_ctc": 1200000, "student_count": 15},
      {"label": "12 - 20 LPA", "minimum_ctc": 1200000, "maximum_ctc": 2000000, "student_count": 8},
      {"label": "20 - 30 LPA", "minimum_ctc": 2000000, "maximum_ctc": 3000000, "student_count": 3},
      {"label": "30 - 50 LPA", "minimum_ctc": 3000000, "maximum_ctc": 5000000, "student_count": 2},
      {"label": "50 LPA and above", "minimum_ctc": 5000000, "maximum_ctc": null, "student_count": 0}
    ],
    "multiple_offer_statistics": {
      "total_confirmed_offers": 135,
      "students_with_single_offer": 108,
      "students_with_multiple_offers": 12,
      "maximum_offers_per_student": 3,
      "offer_distribution": [
        {"number_of_offers": 1, "student_count": 108},
        {"number_of_offers": 2, "student_count": 9},
        {"number_of_offers": 3, "student_count": 3}
      ]
    },
    "recent_recruitment_activity": [
      {
        "application_id": 501,
        "job_id": 42,
        "company_name": "Example Technologies",
        "job_title": "Software Engineer Intern",
        "reg_no": "2427030001",
        "status": "SHORTLISTED",
        "current_round": 10,
        "round_name": "DSA assessment",
        "updated_at": "2027-01-10T12:00:00+05:30"
      }
    ]
  }
  ```
- Note: `packages`, `package_distribution`, and `monthly_placements` use `period_placements` (filtered by `from_date`/`to_date`), whereas `students.total_placed`, `department_wise`, and `multiple_offer_statistics` reflect all placements for the cohort (`batch`, `degree_id`, `program_id`).

---

### 8.3 Generate Placement Report
`POST /api/tpo/reports/` — **TPO Admin**

- **Request Body** (only `filters`, `columns`, `group_by` are allowed; all optional):
  ```json
  {
    "filters": {
      "batches": [2024],
      "graduation_years": [2028],
      "degree_ids": [2],
      "program_ids": [14],
      "companies": ["Example Technologies"],
      "job_ids": [42],
      "job_types": ["Internship"],
      "placement_status": "ALL",
      "min_ctc": 500000,
      "max_ctc": 2000000,
      "date_from": "2027-01-01",
      "date_to": "2027-06-30"
    },
    "group_by": "program",
    "columns": ["reg_no", "name", "program", "cgpa", "placement_status", "company_name", "ctc"]
  }
  ```
- **Allowed `filters`:**
  - `batches` (list of positive ints -> `admission_year`), `graduation_years` (list of positive ints), `degree_ids`, `program_ids`, `job_ids` (list of positive ints)
  - `companies` (list of non-empty strings), `job_types` (list of non-empty strings matching `job_details.job_type`)
  - `placement_status`: `"ALL"` (default), `"PLACED"`, or `"UNPLACED"`
  - `min_ctc`, `max_ctc` (INR decimals `>= 0`, `min_ctc <= max_ctc`)
  - `date_from`, `date_to` (`YYYY-MM-DD` strings, `date_from <= date_to`, filters `placed_at__date`)
- **Allowed `group_by` Values (or `null`/omitted):**
  - Student cohort groups: `"batch"`, `"graduation_year"`, `"degree"`, `"degree_id"`, `"program"`, `"program_id"`, `"specialization"`
  - Placement groups: `"company_name"`, `"job_type"`
- **Allowed `columns` Values (or `null`/omitted for all columns):**
  `reg_no`, `name`, `email`, `batch`, `graduation_year`, `degree_id`, `degree`, `program_id`, `program`, `specialization`, `cgpa`, `active_backlogs`, `total_backlogs`, `placement_status`, `placement_id`, `job_id`, `company_name`, `job_title`, `job_type`, `ctc`, `stipend`, `placement_details`, `placed_at`.
- **Success Response (`200`):**
  ```json
  {
    "generated_at": "2027-01-10T06:30:00Z",
    "filters": { "...": "echoed request filters" },
    "group_by": "program",
    "summary": {
      "total_students": 200,
      "placed_students": 80,
      "unplaced_students": 120,
      "total_placements": 88,
      "placement_percentage": 40.0,
      "highest_ctc": "4500000.00",
      "lowest_ctc": "450000.00",
      "average_ctc": "1250000.00",
      "median_ctc": "1000000.00"
    },
    "grouped_statistics": [
      {
        "program": "Computer Science",
        "total_students": 200,
        "placed_students": 80,
        "unplaced_students": 120,
        "total_placements": 88,
        "placement_percentage": 40.0,
        "highest_ctc": "4500000.00",
        "lowest_ctc": "450000.00",
        "average_ctc": "1250000.00",
        "median_ctc": "1000000.00"
      }
    ],
    "total_rows": 208,
    "rows": [
      {
        "reg_no": "2427030001",
        "name": "Sample Student",
        "program": "Computer Science",
        "cgpa": "9.17",
        "placement_status": "PLACED",
        "company_name": "Example Technologies",
        "ctc": "1200000.00"
      }
    ]
  }
  ```
  - Note: A student with multiple confirmed placements produces **one row per placement** when `placement_status` is `"ALL"` or `"PLACED"`. Unplaced students have `null` for placement columns.

---

### 8.4 Announcements & Notification Records
- `POST /api/tpo/announcements/` — **TPO Admin**
  - **Request Body** (exact keys `{"title", "message", "recipients"}` only):
    ```json
    {
      "title": "Placement orientation",
      "message": "Please review the updated recruitment schedule.",
      "recipients": {"all": true}
    }
    ```
  - `title` trimmed `1..255` chars; `message` non-empty trimmed string; `recipients` non-empty JSON object (e.g. `{"all": true}` or `{"reg_nos": [...]}`).
  - **Success Response (`201`):**
    ```json
    {
      "notification_id": 9,
      "type": "ANNOUNCEMENT",
      "title": "Placement orientation",
      "message": "Please review the updated recruitment schedule.",
      "recipients": {"all": true},
      "created_at": "2027-01-10T06:30:00Z"
    }
    ```
- **Current Notification Boundary:**
  - `tpo/services.py` automatically persists `NOTIFICATION` rows in `notifications` on job publish/reopen/close/complete/updates/edit-window/shortlist/reject/select/offer-decline/placement-confirm.
  - **There is currently NO student `GET /notifications/` endpoint implemented.** Do not build notification feed API calls until the backend feed endpoint is added.

---

## 9. Frontend Implementation Specification (Build from Scratch)

### 9.1 Recommended Frontend Architecture
- **API Client / BFF:**
  - Store the JWT in an `HttpOnly` session cookie (via Next.js BFF routes) or secure memory/session boundary—never in URLs, analytics, or public logs.
  - All BFF proxy routes must forward to `/api/accounts/...`, `/api/biodata/...`, `/api/placement/...`, `/api/tpo/...`, `/api/dash/...` with trailing slashes preserved.
  - On any `401` from a protected API, clear session state and redirect to `/login`.
  - Implement a single response-error parser handling DRF string/array/field-map/structured (`reasons`, `invalid_reg_nos`) payloads.
- **Role-Based Route Guards:**
  - Unauthenticated -> `/login`, `/signup`, `/forgot-password`.
  - First-login challenge (`password_change_required: true`) -> **only** `/change-password` (using `password_change_token` in sessionStorage/memory, cleared once exchanged for JWT).
  - `role === "student"` -> Student routes (`/student/...`).
  - `role === "tpo"` -> TPO routes (`/tpo/...`). If a TPO endpoint returns `403` (e.g., non-admin TPO like HOD), show an explicit Access Denied screen rather than looping.

### 9.2 Student Screens & Exact API Bindings

| Screen | Endpoints & Exact Behavior |
| :--- | :--- |
| **Signup** | `POST /api/accounts/signup/` with `{email}`. Validate university email format client-side (`name.24xxxxxxxx@muj.manipal.edu`) before submit. Show instruction to check email for temporary password; handle `409` with link to Login/Forgot Password. |
| **Login** | `POST /api/accounts/login/`. If `password_change_required: true`, route to mandatory First-Login Password Change holding `password_change_token`. Otherwise save `token` + `role` and route to Student/TPO Dashboard. |
| **Forgot Password** | Step 1: `POST /api/accounts/resetpw/` -> start 60s resend cooldown timer. Step 2 (optional): `POST /api/accounts/validateotp/`. Step 3: `POST /api/accounts/newpw/` -> route to Login on `200`. |
| **Change Password** | `POST /api/accounts/change-password/`. Mode A (first-login): send `{password_change_token, new_password}`, store returned `token`, route to Dashboard. Mode B (signed in): send `{current_password, new_password}` with Bearer header, replace stored `token`. |
| **Logout** | `POST /api/accounts/logout/`, then always clear local session/cookies/query cache (even if backend returns 401/network error). |
| **Student Dashboard** | `GET /api/dash/student/`. Render `student_overview`, `profile_completion` checklist, `verification` badge (`profile_verified === 1`), `academic_performance`, `recommended_jobs`, `upcoming_rounds`, `upcoming_deadlines` (countdown from `seconds_remaining` + re-fetch on expiry), `pending_actions`, `recent_activity`, `placement_offers`. Do not use `editable_applications` from dashboard to gate editing (check `/api/placement/applications/`). |
| **My Profile — Personal** | `GET /api/biodata/personal/` & `POST /api/biodata/personal/`. Lock any field whose value is non-null (`!== null`). Render Aadhaar/PAN as read-only masked strings when non-null; show clear warning/disable Aadhaar & PAN submit until backend encryption fix is deployed (see 10.1). Only include newly filled non-empty fields in `POST`. |
| **My Profile — Academics** | `GET /api/biodata/degrees/`, `GET /api/biodata/programs/?degree_id=...`, `GET /api/biodata/academic/`, `POST /api/biodata/academic/`. Lock non-null `program_id`, `admission_year`, `graduation_year`, `lateral_entry` (`false` is locked!), `education_gap_years` (`0` is locked!), and existing non-null semester SGPAs. `cgpa`, `backlogs`, `profile_verified` are always read-only. Re-fetch `GET` after `POST`. |
| **My Profile — Qualifications** | `GET /api/biodata/qualifications/`, `POST /api/biodata/qualifications/`, `DELETE /api/biodata/qualifications/?qualification_id=...`. Show verified badge (`verified === 1`); hide Edit/Delete when `verified === 1`. Confirm before `DELETE`. Disable new qualification creation until file upload endpoint is available or user has `file_ids`. |
| **My Profile — Resumes** | `GET /api/biodata/resumes/`, `POST /api/biodata/resumes/`, `DELETE /api/biodata/resumes/?file_id=...`. Show metadata (`file_name`, `file_size`, `uploaded_at`). |
| **Profile Corrections** | `GET /api/biodata/correction-requests/` & `POST /api/biodata/correction-requests/`. Allow selecting section/fields or submitting a free-text `reason`; display `PENDING`/`RESOLVED`/`REJECTED`, `resolved_at`, `remark`, and `resolution`. |
| **Job Opportunities** | `GET /api/placement/jobs/`. Show all `PUBLISHED`/`CLOSED`/`COMPLETED` jobs, INR formatted as LPA (`ctc / 100000`), `status`, and `is_application_open` countdown. Clicking Apply calls `GET /api/placement/jobs/{job_id}/apply/` — if `403`, display the returned `reasons[]` clearly in an Ineligible modal/banner. |
| **Dynamic Apply Form** | Render `application_fields` in exact array order using a reusable dynamic field component keyed by `field.id`. Fields with `readonly: true` display backend value and are non-editable (still display them so user sees what biodata is submitted). On `POST /api/placement/jobs/{job_id}/apply/`, submit `{answers}` keyed by `field.id` (`boolean`/`checkbox` -> `true`/`false`; `number` -> numeric; `multiselect` -> `string[]`). |
| **My Applications** | `GET /api/placement/applications/` -> table/cards showing `status`, `current_round.name`, `pending_updates_count`, and Edit/Withdraw buttons strictly gated by `can_edit` / `can_withdraw`. |
| **Application Detail / Edit / Withdraw / Updates** | `GET /api/placement/applications/{job_id}/` -> show `recruitment_timeline`, `status_history`, saved `answers`. Edit submits `PATCH` `{action: "EDIT", answers: <changed_keys_only>}`. Withdraw requires confirmation modal and submits `PATCH` `{action: "WITHDRAW"}`. Pending updates: `GET /api/placement/applications/{job_id}/updates/` -> render one form per `update_id` -> `POST` `{update_id, answers}`. |
| **My Placements** | `GET /api/placement/my-placements/` -> show `is_placed`, `highest_ctc`, and list of confirmed offers (`ctc`, `stipend`, `placement_details`, `placed_at`). |

### 9.3 TPO Admin Screens & Exact API Bindings

| Screen | Endpoints & Exact Behavior |
| :--- | :--- |
| **TPO Dashboard** | `GET /api/dash/tpo/` with optional `batch`, `degree_id`, `program_id`, `from_date`, `to_date` filters (load degrees/programs or allow numeric batch/date pickers). Render KPI cards (`students`, `recruitment`, `verification`, `packages`), charts for `department_wise`, `monthly_placements`, `package_distribution`, `multiple_offer_statistics`, and `recent_recruitment_activity`. |
| **Jobs List** | `GET /api/tpo/jobs/` -> show `job_id`, `company_name`, `job_title`, `status`, `created_by`, `total_applications`, `edit_window_open`, `created_at`. |
| **Create / Edit Job** | `POST /api/tpo/jobs/create/` and `GET`/`PATCH`/`DELETE /api/tpo/jobs/{job_id}/manage/`. Include builders for: (a) Basic info + INR `ctc` + `job_details`, (b) `eligibility_criteria` (enforce mutual exclusivity of `allow_placed_students` vs `placement_rule`), (c) `application_fields` builder (validate regex `[a-zA-Z_][a-zA-Z0-9_]*`, enforce `source="biodata"` for any of the 22 `BIODATA_FIELDS` names, options for select/radio/multiselect), (d) `recruitment_timeline` builder (positive unique `round_id`, protect used rounds from removal after publish), (e) Lifecycle controls: Publish (`opens_at`, `closes_at`), Close, Reopen (new future `closes_at > old`), Complete (confirm irreversible), Edit Window toggle (`edit_allowed`, `edit_closes_at`), Delete Draft (confirm, only when `DRAFT` and 0 applications). |
| **Request Additional Info** | On `PUBLISHED`/`CLOSED` jobs: `POST /api/tpo/jobs/{job_id}/updates/` with `{fields: [...]}`. Validate `id` uniqueness against existing original + update fields. |
| **Applicants Grid & Excel** | `GET /api/tpo/jobs/{job_id}/applicants/` with optional `reg_no`, `round_id`, `status` filters. Render columns in exact `columns[]` order (`key` / `label`). Client-side Excel export writes `reg_no` as string and escapes formula prefixes. |
| **Bulk Round Shortlist / Reject / Select** | Client-side Excel/CSV parser extracts unique 10-digit `reg_no` strings, validates format, previews count, shows explicit confirmation if `reject_remaining: true` (and displays exact source stage count), then calls `PATCH /api/tpo/jobs/{job_id}/applicants/`. On `400` with `invalid_reg_nos`, highlight those exact registration numbers. Refresh applicants & job details on `200`. |
| **Offer Declined & Confirm Placements** | From `SELECTED` applicants: either `PATCH /api/tpo/jobs/{job_id}/applicants/` with `{reg_nos, status: "OFFER_DECLINED"}`, or `POST /api/tpo/jobs/{job_id}/placements/` with `{placements: [{reg_no, ctc, stipend, placement_details}]}` (also allow local Excel import -> JSON array). View confirmed results via `GET /api/tpo/jobs/{job_id}/placements/`. Complete job only after all `SELECTED` students are resolved (`PLACED` or `OFFER_DECLINED`). |
| **Correction Queue & Student Profile Verification** | `GET /api/tpo/correction-requests/` (filter `status`, `reg_no`) -> click row -> `GET /api/tpo/students/{reg_no}/profile/` -> show side-by-side comparison of current profile vs `requested_changes` -> TPO explicitly edits values in `changes`, toggles `cgpa_verified`, enters `remark`, and submits `PATCH /api/tpo/students/{reg_no}/profile/` with `status: "RESOLVED"` or `"REJECTED"`. Also allow direct `GET` + `PATCH` on any student `reg_no` without a request. |
| **Placement Reports** | `POST /api/tpo/reports/` -> filter builder (`batches`, `graduation_years`, `degree_ids`, `program_ids`, `companies`, `job_ids`, `job_types`, `placement_status`, `min_ctc`/`max_ctc` in INR, `date_from`/`date_to`), `group_by` selector, `columns` picker -> render `summary`, `grouped_statistics`, and `rows` table + client-side Excel export. |
| **Announcements** | `POST /api/tpo/announcements/` with `{title, message, recipients}` (e.g., `{"all": true}`). Show confirmation that the announcement record was stored; do not claim push/email delivery or show a TPO announcement inbox (none exists). |

### 9.4 State Machine Reference

**Job Lifecycle:**
```text
DRAFT ──▶ PUBLISHED ◀──▶ CLOSED ──▶ COMPLETED
  │                                  (terminal; edit_allowed=false)
  └──(0 apps only)──▶ DELETED
```

**Application Lifecycle:**
```text
APPLIED ──▶ SHORTLISTED (round[0]) ──▶ ... ──▶ SHORTLISTED (round[n-1]) ──▶ SELECTED ──▶ PLACED
   │              │                                   │                       │
   ├──▶ REJECTED  ├──▶ REJECTED                       ├──▶ REJECTED           └──▶ OFFER_DECLINED
   └──▶ WITHDRAWN └──▶ WITHDRAWN                      └──▶ WITHDRAWN
(If recruitment_timeline is empty: APPLIED ──▶ SELECTED directly.)
```

---

## 10. Verified Backend Caveats & Deferred Features

Frontend and backend teams must account for these exact behaviors observed in the current repository before go-live:

1. **Aadhaar/PAN Encryption Broken (`FIELD_ENCRYPTION_KEY` & DB Column Size):**
   - `biodata/services.py` calls `settings.FIELD_ENCRYPTION_KEY`, which is missing from `atlan/settings.py` and `.env`.
   - `student_personal.aadhaar_no` and `pan_no` in PostgreSQL and `database/models.py` are `varchar(12)` / `varchar(10)`, too short for Fernet ciphertext.
   - **Frontend impact:** Until fixed on backend/DB, submitting `aadhaar_no`/`pan_no` on `POST /api/biodata/personal/` will fail with `500`. Keep Aadhaar/PAN inputs disabled or omitted until backend deploys the fix.
2. **TPO Semester Results Update Wipes `cgpa` (`utils/profile_corrections.py`):**
   - `calculate_cgpa()` in `biodata/services.py` returns `None` (`# TODO`). Unlike `biodata/services.py`, `apply_academic()` in `utils/profile_corrections.py` sets `academic.cgpa = calculate_cgpa(reg_no)` without checking `if cgpa is not None`.
   - **Frontend impact:** Whenever TPO submits `changes.semester_results` in `PATCH /api/tpo/students/{reg_no}/profile/`, always include the official `changes.academic.cgpa` in the same request until `calculate_cgpa()` is implemented.
3. **Student Dashboard `editable_applications` Uses Legacy Flag (`dash/services.py`):**
   - `get_student_dashboard()` filters `editable_applications` using `application.edit_allowed` (always `False` on new submissions) instead of `job.edit_allowed && now < job.edit_closes_at`.
   - **Frontend impact:** Determine editability using `can_edit` from `GET /api/placement/applications/` or `GET /api/placement/jobs/{job_id}/apply/`, not `dashboard.editable_applications`.
4. **No Standalone File Upload / Presigned View Endpoints Yet:**
   - `utils/filemanager.py` and `upload_resumes()`/`remove_resume_with_file()` exist in Python, and `Resumes`/`OtherQualifications` views currently only accept `file_ids` JSON. No `/files/` HTTP endpoint exists yet for uploading raw PDFs or fetching presigned view URLs.
5. **Notification Feed & `course_name` in Programs:**
   - No student `GET` notifications endpoint exists yet (`StudentDashboard.announcements` returns `[]`).
   - `GET /api/biodata/programs/` does not return `course_name`; format labels from `degree_code` / `degree_name`, `specialization`, and `mode`.
   - `GET /api/biodata/academic/` also does not return `course_name`.
6. **OpenAPI / Swagger Warnings:**
   - `biodata` views and `tpo` profile-correction views lack `@extend_schema` / `serializer_class`, and `AtlantixJWTAuthentication` lacks an OpenAPI extension—so `/api/schema/` omits those endpoints and Bearer auth definitions. Use **this document** and live endpoint testing as the source of truth rather than relying solely on generated `/api/schema/`.
7. **TPO Views Minor Cleanup Needed:**
   - `tpo/views.py` line 126 has `from accounts.Auth import AtlantixJWTAuthentication` indented inside `GenerateReport` (harmless because `ProfileCorrectionRequests` and `ManageStudentProfile` use the aliased `JWTStatelessUserAuthentication`, which is `AtlantixJWTAuthentication`, but should be cleaned up).
