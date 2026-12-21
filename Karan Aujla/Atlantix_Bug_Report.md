# Atlantix Backend & Integration Bug Report

**Audit Basis:** Static inspection of the current codebase plus non-destructive read-only execution checks against the local `atlanta` PostgreSQL database (`python manage.py check`, schema introspection, and read-only service queries).  
**Environment Note:** Live destructive writes against production (`NEON_DATABASE_URL`) were not executed. Expected vs. executed verification status is explicitly noted for every item.

---

## Summary Matrix

| Category | Critical | High | Medium | Low | Total |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **A. Genuine Backend Bugs & Code/DB Gaps** | 1 | 2 | 3 | 3 | **9** |
| **B. Intentionally Deferred / Unimplemented Features** | 0 | 2 | 2 | 0 | **4** |
| **C. Frontend Integration Mismatches (BFF & Hooks)** | 2 | 2 | 2 | 0 | **6** |

---

## Part A — Genuine Backend Bugs & Code/DB Gaps

### BUG-001 — PostgreSQL `student_personal` Aadhaar/PAN Columns Too Narrow for Fernet Ciphertext
- **Severity:** Critical
- **Verification Status:** Verified by live PostgreSQL `information_schema.columns` query; write failure derived from code + DB schema.
- **Affected API:** `POST /api/biodata/personal/`, `GET /api/biodata/personal/`
- **Exact File & Line:**
  - [biodata/services.py](file:///c:/Users/princ/OneDrive/Desktop/MUJ%20Atlantic/biodata/services.py#L327-L356) (`encrypt_value`, `decrypt_value`, `mask_value`)
  - [biodata/services.py](file:///c:/Users/princ/OneDrive/Desktop/MUJ%20Atlantic/biodata/services.py#L517-L527) (`save_personal_details`)
  - [alt 2.sql](file:///c:/Users/princ/OneDrive/Desktop/MUJ%20Atlantic/alt%202.sql#L42-L44) vs [alt 2.sql](file:///c:/Users/princ/OneDrive/Desktop/MUJ%20Atlantic/alt%202.sql#L64-L66)
- **Root Cause:** `alt 2.sql` first added `aadhaar_no VARCHAR(12)` and `pan_no VARCHAR(10)` (lines 42–44), so the later `ADD COLUMN IF NOT EXISTS aadhaar_no TEXT, ADD COLUMN IF NOT EXISTS pan_no TEXT` (lines 64–66) was a no-op on databases that already ran lines 42–44. Although `database/models.py` (`StudentPersonal`) was updated to `TextField`, the live local `atlanta` PostgreSQL table still has `character varying(12)` and `character varying(10)`. Fernet ciphertexts are ~100+ characters.
- **Steps to Reproduce:**
  1. Authenticate as a student with `aadhaar_no = null` or `pan_no = null`.
  2. `POST /api/biodata/personal/` with `{"aadhaar_no": "234567890123"}` or `{"pan_no": "ABCDE1234F"}`.
- **Actual Behaviour:** `encrypt_value()` succeeds, and PostgreSQL rejects the `INSERT`/`UPDATE` with `django.db.utils.DataError: value too long for type character varying(12)` (500 Internal Server Error).
- **Expected Behaviour:** Encrypted Aadhaar/PAN strings persist cleanly and `GET /api/biodata/personal/` returns masked values (`********0123`, `******234F`).
- **Recommended Fix:** Run `ALTER TABLE student_personal ALTER COLUMN aadhaar_no TYPE TEXT, ALTER COLUMN pan_no TYPE TEXT;` on every database environment (local and Neon).

---

### BUG-002 — `decrypt_value()` Crashes on Any Legacy Unencrypted Aadhaar/PAN Row
- **Severity:** High
- **Verification Status:** Derived from code inspection.
- **Affected API:** `GET /api/biodata/personal/`
- **Exact File & Line:** [biodata/services.py](file:///c:/Users/princ/OneDrive/Desktop/MUJ%20Atlantic/biodata/services.py#L338-L356) (`decrypt_value`, `mask_value`)
- **Root Cause:** `mask_value()` unconditionally calls `decrypt_value(value)` (`Fernet(...).decrypt(...)`). If any `student_personal` row contains legacy plaintext Aadhaar (12 digits) or PAN (10 chars) inserted before encryption was introduced, `Fernet.decrypt()` raises `cryptography.fernet.InvalidToken`.
- **Steps to Reproduce:**
  1. Have a row in `student_personal` where `aadhaar_no` is plaintext `"234567890123"`.
  2. Call `GET /api/biodata/personal/`.
- **Actual Behaviour:** Unhandled `InvalidToken` exception -> HTTP 500.
- **Expected Behaviour:** Either migrate all legacy rows to Fernet ciphertext or handle `InvalidToken` safely (masking valid plaintext patterns or failing gracefully without exposing raw values).
- **Recommended Fix:** Migrate any existing plaintext `aadhaar_no`/`pan_no` rows to Fernet tokens, or catch `InvalidToken` in `mask_value()` for legacy 10/12-char values while encrypting on read/migration.

---

### BUG-003 — `SEMESTER_CREDITS` Only Configured for Semesters 1–5
- **Severity:** High
- **Verification Status:** Verified via mocked `python manage.py shell` execution (`ValidationError` raised for semester 6).
- **Affected API:** `POST /api/biodata/academic/`, `PATCH /api/tpo/students/{reg_no}/profile/`
- **Exact File & Line:** [biodata/services.py](file:///c:/Users/princ/OneDrive/Desktop/MUJ%20Atlantic/biodata/services.py#L94-L100) and [L648-L654](file:///c:/Users/princ/OneDrive/Desktop/MUJ%20Atlantic/biodata/services.py#L648-L654) (`calculate_cgpa`)
- **Root Cause:** `SEMESTER_CREDITS` defines weights only for semesters `1..5`. When `calculate_cgpa(reg_no)` iterates over `StudentSemesterResults`, any non-null SGPA for semester `6`, `7`, or `8` raises `ValidationError({"semester_results": "Credit weight not configured for semester ..."})`.
- **Steps to Reproduce:**
  1. Call `POST /api/biodata/academic/` with `{"semester_results": [{"semester": 6, "sgpa": 8.80}]}`.
- **Actual Behaviour:** `400 Bad Request` (`{"semester_results": "Credit weight not configured for semester 6"}`), rolling back the entire academic update.
- **Expected Behaviour:** Official credit weights for semesters 6, 7, and 8 (and any degree-specific schedules) are configured so students in later semesters can record SGPAs.
- **Recommended Fix:** Populate `SEMESTER_CREDITS` (or program/degree-mapped credit schedules) with the official MUJ credits for semesters 6, 7, and 8.

---

### BUG-004 — `StudentDashboard` Returns Uncomputed `profile_verified` (Unlike `AcademicDetails`)
- **Severity:** Medium
- **Verification Status:** Derived from code inspection.
- **Affected API:** `GET /api/dash/student/`
- **Exact File & Line:** [dash/services.py](file:///c:/Users/princ/OneDrive/Desktop/MUJ%20Atlantic/dash/services.py#L1127-L1135) vs [biodata/services.py](file:///c:/Users/princ/OneDrive/Desktop/MUJ%20Atlantic/biodata/services.py#L628-L632)
- **Root Cause:** `get_academic_details()` normalizes `profile_verified` to `int(academic.get("profile_verified") == 1 and academic.get("cgpa") is not None)` (returning `0` or `1`). `get_student_dashboard()` reads `getattr(academic, "profile_verified", None)` directly without checking `cgpa is not None` or normalizing missing academic rows to `0`.
- **Steps to Reproduce:**
  1. Call `GET /api/dash/student/` for a student with no `student_academics` row, or a corrupted row with `profile_verified=1` and `cgpa=None`.
- **Actual Behaviour:** `student_overview.profile_verified` and `verification.profile_verified` return `null` (when no row) or `1` (when `cgpa` is `None`), disagreeing with `GET /api/biodata/academic/` (`0`).
- **Expected Behaviour:** Both endpoints return consistent `0` / `1` integer verification status.
- **Recommended Fix:** Reuse `int(getattr(academic, "profile_verified", 0) == 1 and getattr(academic, "cgpa", None) is not None)` in `get_student_dashboard()`.

---

### BUG-005 — `get_student_biodata()` in Placements Returns Integer `profile_verified` (0/1) While Typing It as Boolean
- **Severity:** Medium
- **Verification Status:** Derived from code inspection.
- **Affected API:** `GET /api/placement/jobs/{job_id}/apply/`, `POST /api/placement/jobs/{job_id}/apply/`, `GET /api/placement/applications/{job_id}/`
- **Exact File & Line:** [placements/services.py](file:///c:/Users/princ/OneDrive/Desktop/MUJ%20Atlantic/placements/services.py#L295-L320) (`get_student_biodata`, `BIODATA_FIELD_TYPES`)
- **Root Cause:** `StudentAcademics.profile_verified` is a `SmallIntegerField` (`0` or `1`), so `get_student_biodata()` sets `biodata["profile_verified"] = 0` or `1` (not `True`/`False`). However, `BIODATA_FIELD_TYPES["profile_verified"]` is `"boolean"`.
- **Steps to Reproduce:**
  1. TPO creates a job with an `application_fields` entry `{"id": "verified", "label": "Verified", "source": "biodata", "field": "profile_verified"}`.
  2. Student calls `GET /api/placement/jobs/{job_id}/apply/`.
- **Actual Behaviour:** Field returns `"type": "boolean"` with `"value": 0` or `"value": 1` (integer instead of JSON boolean).
- **Expected Behaviour:** `"type": "boolean"` fields should return JSON `true`/`false` (or `"type": "number"` if `0`/`1`).
- **Recommended Fix:** Convert `biodata["profile_verified"]` to `bool(academic.profile_verified == 1 and academic.cgpa is not None)` in `get_student_biodata()` when `academic` exists.

---

### BUG-006 — `ALLOWED_HOSTS` Rejects `testserver` & No CORS Configuration Exists for Direct Browser Calls
- **Severity:** Medium
- **Verification Status:** Verified via `Client().get(...)` returning `400 DisallowedHost` during earlier Django test client run.
- **Affected API:** All Django endpoints (test client & direct cross-origin browser usage)
- **Exact File & Line:** [atlan/settings.py](file:///c:/Users/princ/OneDrive/Desktop/MUJ%20Atlantic/atlan/settings.py#L14-L19)
- **Root Cause:** `ALLOWED_HOSTS = ["localhost", "127.0.0.1", ".up.railway.app"]` excludes `"testserver"` (Django's default `APIClient`/`Client` host). Additionally, `django-cors-headers` is not installed/configured if a SPA calls Django directly without a BFF proxy.
- **Steps to Reproduce:**
  1. Instantiate `django.test.Client()` or DRF `APIClient()` without `HTTP_HOST="127.0.0.1"`.
  2. Perform any request.
- **Actual Behaviour:** `DisallowedHost: Invalid HTTP_HOST header: 'testserver'` (`400 Bad Request`).
- **Expected Behaviour:** Django test suite runs cleanly with default `Client`/`APIClient`.
- **Recommended Fix:** Conditionally include `"testserver"` when `DEBUG` or running tests (`"test" in sys.argv`), and configure `django-cors-headers` if cross-origin browser access is used instead of a same-origin BFF.

---

### BUG-007 — `create_profile_request()` Allows Empty `changes` Payload (`{}`)
- **Severity:** Low
- **Verification Status:** Derived from code inspection.
- **Affected API:** `POST /api/biodata/correction-requests/`
- **Exact File & Line:** [utils/profile_corrections.py](file:///c:/Users/princ/OneDrive/Desktop/MUJ%20Atlantic/utils/profile_corrections.py#L159-L173)
- **Root Cause:** `changes = normalize_changes(data.get("changes", {}), reg_no)` returns `{}` if `"changes"` is omitted or empty, and `create_profile_request()` does not check whether `"changes"` was invalidly empty or non-empty when provided. (Allowing reason-only requests may be intentional, so verify business intent before changing.)
- **Steps to Reproduce:** `POST /api/biodata/correction-requests/` with `{"reason": "Test", "changes": {"personal": {}}}`.
- **Actual Behaviour:** Succeeds (`201`) storing `requested_changes: {}`.
- **Expected Behaviour:** Either document reason-only requests explicitly (currently documented) or reject empty nested section objects (`"personal": {}`).
- **Recommended Fix:** Reject empty section objects inside `normalize_changes()` if `"personal"`/`"academic"`/`"semester_results"`/`"qualifications"` key is supplied with `{}`/`[]`.

---

### BUG-008 — `TpoDashboard` Counts `profile_verified=1` Rows Even If `cgpa` Were `NULL`
- **Severity:** Low
- **Verification Status:** Derived from code inspection (PostgreSQL query verified to run as `WHERE profile_verified = 1`).
- **Affected API:** `GET /api/dash/tpo/`
- **Exact File & Line:** [dash/services.py](file:///c:/Users/princ/OneDrive/Desktop/MUJ%20Atlantic/dash/services.py#L318-L323)
- **Root Cause:** `academics.filter(profile_verified=True)` checks only `profile_verified = 1` without `cgpa__isnull=False`, unlike `get_academic_details()`.
- **Recommended Fix:** Use `academics.filter(profile_verified=1, cgpa__isnull=False)` for strict parity.

---

### BUG-009 — Zero Automated Backend Test Coverage
- **Severity:** Low (QA Risk)
- **Verification Status:** Verified by inspecting all `*tests*.py` files.
- **Affected API:** Entire backend (`accounts`, `biodata`, `placements`, `tpo`, `dash`, `utils`)
- **Exact File & Line:**
  - [biodata/tests.py](file:///c:/Users/princ/OneDrive/Desktop/MUJ%20Atlantic/biodata/tests.py#L1-L3)
  - [placements/tests.py](file:///c:/Users/princ/OneDrive/Desktop/MUJ%20Atlantic/placements/tests.py#L1-L3)
  - [tpo/tests.py](file:///c:/Users/princ/OneDrive/Desktop/MUJ%20Atlantic/tpo/tests.py#L1-L3)
  - [dash/tests.py](file:///c:/Users/princ/OneDrive/Desktop/MUJ%20Atlantic/dash/tests.py#L1-L3)
  - [database/tests.py](file:///c:/Users/princ/OneDrive/Desktop/MUJ%20Atlantic/database/tests.py#L1-L3)
  - (`accounts/tests.py` does not exist)
- **Actual Behaviour:** `python manage.py test` runs 0 tests.
- **Recommended Fix:** Add `APITestCase` suites covering the acceptance matrix in `Atlantix_API_Testing_Documentation.md`.

---

## Part B — Intentionally Deferred / Unimplemented Features

*(These are not broken code paths; their HTTP/UI layers are intentionally not yet implemented.)*

1. **DEF-001 — Standalone File Upload, Presigned View URL & File Delete HTTP Endpoints**
   - **Files:** [utils/filemanager.py](file:///c:/Users/princ/OneDrive/Desktop/MUJ%20Atlantic/utils/filemanager.py#L187-L336), [biodata/services.py](file:///c:/Users/princ/OneDrive/Desktop/MUJ%20Atlantic/biodata/services.py#L1533-L1608), [biodata/views.py](file:///c:/Users/princ/OneDrive/Desktop/MUJ%20Atlantic/biodata/views.py#L226-L266)
   - **Status:** `upload_file`, `view_file`, `delete_file`, `list_files` and `upload_resumes` / `remove_resume_with_file` exist as Python helpers, but `biodata/views.py` and `biodata/urls.py` only expose `file_ids`-based linking/unlinking on `Resumes` and `OtherQualifications`. No HTTP route exists to upload raw PDF bytes to Backblaze B2 or obtain presigned download URLs.

2. **DEF-002 — Student Notification Read Feed & Recipient Matching Semantics**
   - **Files:** [utils/notifications.py](file:///c:/Users/princ/OneDrive/Desktop/MUJ%20Atlantic/utils/notifications.py#L10-L37), [tpo/services.py](file:///c:/Users/princ/OneDrive/Desktop/MUJ%20Atlantic/tpo/services.py#L1620-L1743), [dash/services.py](file:///c:/Users/princ/OneDrive/Desktop/MUJ%20Atlantic/dash/services.py#L1620)
   - **Status:** `notifications` rows are persisted on TPO events and `POST /api/tpo/announcements/`, but no student `GET` feed endpoint exists, `StudentDashboard["announcements"]` returns `[]`, and `recipients` targeting rules are deferred.

3. **DEF-003 — Official Academic Excel Bulk Import**
   - **Status:** No backend endpoint exists to upload an official CGPA/backlog Excel sheet; verification and official CGPA updates currently run per-student via `PATCH /api/tpo/students/{reg_no}/profile/`.

4. **DEF-004 — Non-Admin TPO (e.g. HOD) Endpoints**
   - **Files:** [tpo/views.py](file:///c:/Users/princ/OneDrive/Desktop/MUJ%20Atlantic/tpo/views.py#L25-L29), [dash/views.py](file:///c:/Users/princ/OneDrive/Desktop/MUJ%20Atlantic/dash/views.py#L41-L52)
   - **Status:** Deliberately excluded from this module; non-admin `Tpo` rows receive `403 Access denied` on all TPO endpoints.

---

## Part C — Frontend Integration Mismatches (Next.js BFF & React Hooks)

*(Full endpoint-by-endpoint table is in Section 7 of `Atlantix_API_Testing_Documentation.md`.)*

1. **FE-001 (Critical) — BFF Auth Routes Point to Non-Existent or Wrong Django Paths**
   - [frontend/src/app/api/auth/login/route.ts](file:///c:/Users/princ/OneDrive/Desktop/MUJ%20Atlantic/frontend/src/app/api/auth/login/route.ts#L28) calls `/accounts/logon/` (actual: `/api/accounts/login/`) and [line 62](file:///c:/Users/princ/OneDrive/Desktop/MUJ%20Atlantic/frontend/src/app/api/auth/login/route.ts#L62) calls `/accounts/me/` (does not exist).
   - [frontend/src/app/api/auth/validate/route.ts](file:///c:/Users/princ/OneDrive/Desktop/MUJ%20Atlantic/frontend/src/app/api/auth/validate/route.ts#L5) calls `/accounts/validate/` (actual: `/api/accounts/validateotp/`).
   - [signup/route.ts](file:///c:/Users/princ/OneDrive/Desktop/MUJ%20Atlantic/frontend/src/app/api/auth/signup/route.ts#L5), [resetpw/route.ts](file:///c:/Users/princ/OneDrive/Desktop/MUJ%20Atlantic/frontend/src/app/api/auth/resetpw/route.ts#L5), [newpw/route.ts](file:///c:/Users/princ/OneDrive/Desktop/MUJ%20Atlantic/frontend/src/app/api/auth/newpw/route.ts#L5), [logout/route.ts](file:///c:/Users/princ/OneDrive/Desktop/MUJ%20Atlantic/frontend/src/app/api/auth/logout/route.ts#L20) all omit `/api/`.

2. **FE-002 (Critical) — BFF Proxy Allowlist Blocks Every Real Backend Endpoint**
   - [frontend/src/lib/config/constants.ts](file:///c:/Users/princ/OneDrive/Desktop/MUJ%20Atlantic/frontend/src/lib/config/constants.ts#L15-L27) (`ALLOWED_PROXY_PREFIXES`) allows `/accounts/`, `/students/`, `/jobs/`, `/applications/`, `/offers/`, `/announcements/`, `/notifications/`, `/calendar/`, `/cycles/`, `/support/`, `/admin/` — **none** of `/api/accounts/`, `/api/biodata/`, `/api/placement/`, `/api/tpo/`, `/api/dash/` are permitted, causing `/api/proxy/*` to return `404`.

3. **FE-003 (High) — First-Login Challenge & Password Change Token Rotation Broken in Frontend**
   - `login/route.ts` ([L46-L52](file:///c:/Users/princ/OneDrive/Desktop/MUJ%20Atlantic/frontend/src/app/api/auth/login/route.ts#L46-L52)) fails with `502` when `token` is absent (student first login returns `password_change_token`, not `token`).
   - `useChangePasswordMutation()` ([use-auth.ts#L95](file:///c:/Users/princ/OneDrive/Desktop/MUJ%20Atlantic/frontend/src/features/auth/hooks/use-auth.ts#L95)) calls `apiFetch("/accounts/change-password/")` directly through the proxy, which does not update the `HttpOnly` session cookie with the new rotated `token`, leaving the browser with an invalidated JWT.

4. **FE-004 (High) — Domain Hooks Target Non-Existent Backend Paths, Methods & Response Shapes**
   - `use-dashboard.ts`, `use-profile.ts`, `use-onboarding.ts`, `use-jobs.ts`, `use-applications.ts`, `use-offers.ts`, `use-notifications.ts`, `use-announcements.ts`, `use-calendar.ts`, and `use-admin.ts` target legacy paths (`/students/me/*`, `/jobs/`, `/applications/:id/withdraw/`, `/offers/*`, `/admin/students/*`) instead of `/api/biodata/*`, `/api/placement/*`, `/api/tpo/*`, `/api/dash/*`.

5. **FE-005 (Medium) — `normalizeBackendFailure` Drops DRF Field-Level Errors, Lists & Eligibility Reasons**
   - [frontend/src/lib/bff/proxy-utils.ts](file:///c:/Users/princ/OneDrive/Desktop/MUJ%20Atlantic/frontend/src/lib/bff/proxy-utils.ts#L242-L259) expects `payload.fields` / `payload.message` / `payload.detail`, whereas DRF returns top-level field keys (`{"email": "..."}`), arrays (`["..."]`), `reasons[]`, and `invalid_reg_nos[]`.

6. **FE-006 (Medium) — `apiFetch` Automatic `toCamelCase` / `toSnakeCase` Corrupts Dynamic Keys**
   - [frontend/src/lib/api/client.ts](file:///c:/Users/princ/OneDrive/Desktop/MUJ%20Atlantic/frontend/src/lib/api/client.ts#L65) & [L107](file:///c:/Users/princ/OneDrive/Desktop/MUJ%20Atlantic/frontend/src/lib/api/client.ts#L107) recursively rewrite keys unless `raw: true` is passed, which breaks dynamic `application_fields` `id`s, `answers` objects, and `JobApplicants` `columns`/`rows`.
