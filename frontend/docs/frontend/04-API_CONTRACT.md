# 04 · API Contract

Legend:
- ✅ **Documented**: exists in the backend API reference. Implement exactly as written. Treat as working.
- 🟡 **Proposed**: designed by the frontend. Mock with MSW now; backend confirms or adjusts later. Keep the request/response shapes in `src/types/api.ts` so a change touches one place.

Base URL (server-only): `${BACKEND_URL}`. The browser calls the Next.js BFF; see 02-SYSTEM_DESIGN.md.
Content type: `application/json` (uploads use `multipart/form-data`).
Auth: `Authorization: Bearer <JWT>` added by the BFF.
Error body: `{ "message": string }`. For proposed endpoints, the preferred richer shape is `{ "message": string, "code"?: string, "fields"?: Record<string,string[]> }`; the client accepts both.
Pagination (lists): `{ "count": number, "next": string|null, "previous": string|null, "results": T[] }`, query params `page`, `page_size`.

---

## A. Accounts

### ✅ POST `/accounts/signup/`
Body: `{ "email": string }`
Email pattern: `<letters>.<student-number>@muj.manipal.edu`; number starts with `24` followed by 8 digits, e.g. `student.2412345678@muj.manipal.edu`.
- 200 `{ "message": "Password sent successfully" }`
- 400 invalid/missing email
- 409 `{ "message": "Already registered" }`
- 503 `{ "message": "Failed to send password" }`

### ✅ POST `/accounts/logon/`
Body: `{ "email": string, "password": string }` (accepts `@muj.manipal.edu` and `@jaipur.manipal.edu`)
- 200 `{ "token": string }` (1-hour JWT access token with claims `{ user_id, role: "student" | "tpo", exp }`; no refresh token)
- 400 / 401 `{ "message": "Invalid credentials" }` (frontend shows generic invalid-credentials message)

### ✅ POST `/accounts/resetpw/`
Body: `{ "email": string }` → sends 7-digit reset OTP.
- 200 on success, 503 on email failure.
- Note: treat 500 as a retryable `"Something went wrong, try again"` error (never success).

### ✅ POST `/accounts/validate/`
Body: `{ "email": string, "otp": string|number }`
- 200 `{ "message": "OTP validated successfully" }`
- 400 `{ "message": "Invalid OTP" }`
OTP is 7 digits, lifetime 5 minutes, max 5 attempts.

### ✅ POST `/accounts/newpw/`
Body: `{ "email": string, "otp": string|number, "new_password": string }`
- 200 `{ "message": "Password changed successfully" }`
- Note: treat 500 as a retryable `"Something went wrong, try again"` error (never success).

### ✅ Docs endpoints
`GET /api/schema/` (OpenAPI), `GET /swagger/`, `GET /redoc/`.

### 🟡 GET `/accounts/me/`
Used **only** for display name and onboarding state (`role` and `user_id` come from the JWT claims):
```json
{
  "full_name": "Prince Sharma",
  "must_change_password": false,
  "onboarding_step": 0,
  "onboarding_complete": true
}
```
Until this exists, the frontend reads `id` and `role` from JWT claims and defaults `full_name=""`, `must_change_password=false`, `onboarding_complete=false`.

### 🟡 POST `/accounts/change-password/`
Body: `{ "current_password": string, "new_password": string }` → 200 `{ "message": string }`. Used by first-login and settings.

### 🟡 POST `/accounts/logout/`
Optional. The BFF clears the cookie regardless.

---

## B. Student profile

### 🟡 GET `/students/me/`
Aligned with `database/models.py` (`Student`, `Degree`, `Qualification`); fields without a backing table are marked `(proposed)`:
```json
{
  "reg_no": "2427030565",
  "full_name": "Prince Sharma",
  "gender": "male",
  "date_of_birth": "2006-05-14",
  "muj_email": "prince.2427030565@muj.manipal.edu",
  "phone": "9876543210",
  "whatsapp_number": "9876543210",
  "degree": { "code": "BTECH", "name": "Bachelor of Technology", "level": "UG" },
  "specialization": "CSE",
  "mode": "Regular",
  "current_semester": 4,
  "admission_year": 2024,
  "graduation_year": 2028,
  "lateral_entry": false,
  "education_gap_years": 0,
  "profile_verified": true,
  "verified_at": "2026-12-01T10:00:00Z",
  "qualifications": [
    {
      "id": 1,
      "type": "10th",
      "institution": "Delhi Public School Jaipur",
      "board": "CBSE",
      "percentage": 93.6,
      "cgpa": null,
      "scale": null,
      "verified": true
    }
  ],
  "personal_email": "name@gmail.com",
  "linkedin_url": "",
  "github_url": "",
  "portfolio_url": "",
  "flag": { "is_flagged": false, "comment": "" }
}
```
Proposed fields (no backing table yet): `personal_email`, `linkedin_url`, `github_url`, `portfolio_url`, `flag`. `profile_status` derives in the frontend from `profile_verified` (+ `flag`).
### 🟡 PATCH `/students/me/`
Editable: `full_name` (until verified), `gender`, `phone`, `whatsapp_number`, `date_of_birth`, and proposed optional fields (`personal_email`, `linkedin_url`, `github_url`, `portfolio_url`). Academic and degree fields are read-only (server ignores or 400s them).

### 🟡 GET `/students/me/academics/`
```json
{
  "cgpa": 8.7,
  "active_backlogs": 0,
  "total_backlogs": 0,
  "lateral_entry": false,
  "education_gap_years": 0,
  "admission_year": 2024,
  "graduation_year": 2028,
  "profile_verified": true,
  "verified_at": "2026-12-01T10:00:00Z",
  "updated_for_semester": 4,
  "updated_at": "2026-12-01T10:00:00Z",
  "semesters": [
    { "semester": 1, "sgpa": 9.33 }
  ]
}
```
Proposed metadata (no backing column yet): `updated_for_semester`, `updated_at`.
### 🟡 GET `/students/me/completeness/`
```json
{
  "percent": 70,
  "items": [
    { "key": "personal_details", "label": "Personal details", "done": true, "href": "/profile#personal" },
    { "key": "resume", "label": "Upload a resume", "done": false, "href": "/profile#resumes" }
  ]
}
```
### 🟡 GET `/students/me/dashboard/`
One call powering Home so counts and lists cannot disagree:
```json
{
  "active_drives": 3,
  "applications": 1,
  "unread_notifications": 5,
  "profile_status": "pending",
  "upcoming": [ { "type": "deadline", "job_id": 12, "title": "Acme · SDE Intern", "at": "2026-12-20T18:00:00Z" } ],
  "recent_activity": [ { "id": 1, "text": "Applied to Acme", "at": "2026-12-11T09:00:00Z" } ]
}
```
Rule: `active_drives` equals the `count` of `GET /jobs/?status=open`; `unread_notifications` equals the `count` of `GET /notifications/?status=new`.

---

## C. Resumes

### 🟡 GET `/students/me/resumes/`
`[{ "id": 1, "name": "Resume Prince.pdf", "created_at": "...", "is_primary": true, "warnings": ["Missing contact section"], "size_bytes": 182000 }]`
### 🟡 POST `/students/me/resumes/` (multipart: `file`)
PDF only, max 2 MB (frontend enforces and backend re-validates). Returns the created resume.
### 🟡 PATCH `/students/me/resumes/{id}/` body `{ "is_primary": true }`
### 🟡 DELETE `/students/me/resumes/{id}/`
### 🟡 GET `/students/me/resumes/{id}/download/` → `{ "url": string, "expires_in": 300 }` (short-lived signed URL)

---

## D. Placement cycles

### 🟡 GET `/cycles/`
`[{ "id": 1, "name": "Placement Cycle 2028", "start_date": "2026-08-25", "end_date": "2026-10-23", "enrolled": true, "is_active": true }]`
Frontend default: the single active enrolled cycle; show a switcher only when more than one.

---

## E. Jobs and applications

### 🟡 GET `/jobs/`
Query: `cycle`, `q`, `status` (`open|closed|upcoming`), `eligible` (`true`), `company`, `ordering` (`deadline|-created`), `page`.
Item:
```json
{
  "id": 12,
  "company": { "id": 3, "name": "Acme", "logo_url": null },
  "title": "SDE Intern",
  "job_type": "internship",
  "location": "Bengaluru",
  "ctc_lpa": 12.5,
  "stipend_monthly": 40000,
  "deadline": "2026-12-20T18:00:00Z",
  "status": "open",
  "eligibility": { "eligible": true, "reasons": [] },
  "applied": false
}
```
### 🟡 GET `/jobs/{id}/`
Adds: `description`, `rounds` (ordered stages), `eligibility_rules` (min_cgpa, max_backlogs, branches, batches, min_10th, min_12th), `questions` (custom form fields), `my_application` (or null).
`eligibility.reasons` is a list of human strings, e.g. `"Requires CGPA ≥ 7.5 (yours: 7.2)"`.

### 🟡 POST `/jobs/{id}/apply/`
Headers: `Idempotency-Key: <uuid>`
Body: `{ "resume_id": 1, "answers": [ { "question_id": 1, "value": "…" } ] }`
- 201 application; 409 already applied; 403 not eligible/closed (with `message`).

### 🟡 GET `/applications/`
Item: `{ "id", "job": {id,title,company}, "status", "current_stage", "stages": [ { "name", "status", "scheduled_at" } ], "applied_at" }`
Status enum: `applied | shortlisted | in_process | selected | rejected | withdrawn`.
### 🟡 GET `/applications/{id}/` · POST `/applications/{id}/withdraw/`

---

## F. Offers
### 🟡 GET `/offers/`
`[{ "id", "company", "role", "ctc_lpa", "status": "pending|accepted|declined|expired", "respond_by", "terms_note" }]`
### 🟡 POST `/offers/{id}/accept/` · POST `/offers/{id}/decline/`

---

## G. Communication
### 🟡 GET `/announcements/?cycle={id}` (paginated)
`{ "id", "title", "body_html_safe", "posted_at", "pinned", "attachments": [] }` (body is sanitized server-side; the frontend still sanitizes before rendering).
### 🟡 GET `/notifications/?status=new|history` (paginated)
`{ "id", "title", "body", "kind", "read": false, "created_at", "href": "/jobs/12" }`
### 🟡 GET `/notifications/unread-count/` → `{ "count": 5 }`
### 🟡 POST `/notifications/{id}/read/` · POST `/notifications/read-all/`
### 🟡 GET `/calendar/events/?from=YYYY-MM-DD&to=YYYY-MM-DD`
`[{ "id", "type": "deadline|test|interview|event", "title", "starts_at", "ends_at", "job_id" }]`

## H. Support
### 🟡 POST `/support/requests/`
`{ "category": "academic_correction|account|other", "subject": string, "message": string }` → 201.

---

## I. Admin (phase 4, all 🟡)
| Method | Path | Purpose |
|---|---|---|
| POST | `/admin/imports/academics/` (multipart `file`, `dry_run=true|false`) | Upload semester Excel; dry run returns `{ rows_total, rows_valid, errors:[{row,message}], changes:[…] }` |
| GET | `/admin/imports/` | Import history |
| GET | `/admin/students/` | Search/filter students (paginated) |
| PATCH | `/admin/students/{id}/flag/` | `{ is_flagged, comment }` |
| GET/POST | `/admin/jobs/` | List/create drives |
| GET/PATCH | `/admin/jobs/{id}/` | Edit drive |
| GET | `/admin/jobs/{id}/applicants/` | Applicants list |
| POST | `/admin/jobs/{id}/shortlist/` | Upload/publish shortlist |
| POST | `/admin/announcements/` | Create announcement |
| GET | `/admin/analytics/summary/` | Placement stats |

---

## Contract change protocol
1. Backend dev changes an endpoint → updates `/schema/`.
2. Frontend runs `pnpm gen:api` against `/api/schema/`, fixes type errors.
3. A proposed endpoint that ships is marked ✅ in this file in the same PR that removes its hand-written type.
