# Backend Smoke Test Checklist (`BACKEND_URL` Integration)

Use this checklist for the first run with `BACKEND_URL` pointing to the live Django server (`NEXT_PUBLIC_USE_MOCKS=false`).

## Environment Setup
```bash
BACKEND_URL=http://127.0.0.1:8000
NEXT_PUBLIC_USE_MOCKS=false
NEXT_PUBLIC_FILE_MANAGER_READY=false
SESSION_COOKIE_NAME=atlantic_session
```

## 1. Accounts (`/api/accounts/*`)
| Endpoint | Call | Expected Status & Body Shape | Assumption Confirmed |
|---|---|---|---|
| `POST /api/accounts/signup/` | `{ "email": "name.24XXXXXXXX@muj.manipal.edu" }` | `200` `{ "message": "..." }` (or `409` if duplicate) | Student-only MUJ email regex & SMTP dispatch work |
| `POST /api/accounts/login/` | `{ "email", "password" }` | `200` `{ "token": "<JWT>" }` | JWT contains `user_id`, `role` (`"student"` \| `"tpo"`), `exp` (1h) |
| `POST /api/accounts/resetpw/` | `{ "email" }` | `200` `{ "message": "..." }` (treat `500` as retryable) | OTP email delivery (`7-digit`, 5-min TTL) |
| `POST /api/accounts/validateotp/` | `{ "email", "otp": "1234567" }` | `200` `{ "message": "..." }` | 7-digit OTP validation & 5-attempt limit |
| `POST /api/accounts/newpw/` | `{ "email", "otp", "new_password" }` | `200` `{ "message": "..." }` | Password reset completes cleanly |

## 2. Biodata (`/api/biodata/*`, Student Role Only)
| Endpoint | Call | Expected Status & Body Shape | Assumption Confirmed |
|---|---|---|---|
| `GET /api/biodata/personal/` | Student Bearer token | `200` `{ reg_no, name, email, personal_email, phone_no, whatsapp_no, date_of_birth, gender, aadhaar_no, pan_no }` | Aadhaar/PAN masked; TPO receives `403 {"detail":"Student access only"}` |
| `POST /api/biodata/personal/` | Partial null-only JSON | `200` `{ message, updated_fields }` | Populated fields locked; atomic rollback on `400` |
| `GET /api/biodata/degrees/` | Student Bearer token | `200` `[{ degree_id, degree_code, degree_name, level }]` | Degree master data populated |
| `GET /api/biodata/programs/?degree_id=1` | Student Bearer token | `200` `[{ program_id, degree_id, specialization, mode, degree_code, degree_name }]` | Program filter by `degree_id` works |
| `GET /api/biodata/academic/` | Student Bearer token | `200` `{ reg_no, program_id, ..., cgpa, active_backlogs, total_backlogs, lateral_entry, education_gap_years, profile_verified, verified_at, semester_results }` | Read-only official fields & semester-keyed `sgpa` |
| `POST /api/biodata/academic/` | `{ program_id?, admission_year?, graduation_year?, semester_results? }` | `200` `{ message, updated_fields, inserted_semesters }` | Semester SGPAs stored by `semester` number; existing non-null locked |
| `GET /api/biodata/qualifications/` | Student Bearer token | `200` `[{ qualification_id, qualification_type, ..., verified, documents }]` | Returns `CLASS_10`/`CLASS_12`/etc. |
| `POST /api/biodata/qualifications/` | Create/fill unverified | `200` `{ message, qualification_id, updated_fields, attached_files }` | Atomic validation; `CLASS_10`/`CLASS_12` uniqueness |
| `DELETE /api/biodata/qualifications/?qualification_id=N` | Unverified vs verified ID | `200` on unverified; `403` on verified | Verified qualifications cannot be deleted |
| `GET /api/biodata/resumes/` | Student Bearer token | `200` `[{ file_id, file_name, file_type, file_size, uploaded_at }]` | Resume list shape matches |
| `DELETE /api/biodata/resumes/?file_id=N` | Student Bearer token | `200` `{ message, file_id }` | Resume unlinked cleanly |

## 3. Student Placement (`/api/placement/*`, Student Role Only)
| Endpoint | Call | Expected Status & Body Shape | Assumption Confirmed |
|---|---|---|---|
| `GET /api/placement/jobs/` | Student Bearer token | `200` `{ total_jobs, jobs: [{ job_id, ..., ctc, is_application_open }] }` | Drafts excluded; `ctc` in INR/year |
| `GET /api/placement/jobs/{id}/apply/` | Eligible vs ineligible student | `200` `{ ..., can_apply, already_applied, application_fields }` or `403` `{ message, reasons }` | `403` carries `reasons[]`; biodata fields `readonly: true` |
| `POST /api/placement/jobs/{id}/apply/` | `{ "answers": { ... } }` | `201` `{ message, application_id, job_id, status: "APPLIED", applied_at }` (`400` on duplicate) | Authoritative biodata overrides submitted values |

## 4. TPO Placement (`/api/tpo/*`, TPO Role Only)
| Endpoint | Call | Expected Status & Body Shape | Assumption Confirmed |
|---|---|---|---|
| `POST /api/tpo/jobs/create/` | Job config (`DRAFT` or `PUBLISHED`) | `201` `{ message, job_id, status }` | INR `ctc`, `eligibility_criteria`, `recruitment_timeline`, `application_fields` |
| `GET /api/tpo/jobs/` | TPO Bearer token | `200` `{ total_jobs, jobs: [{ job_id, job_title, company_name, created_by, status, created_at, total_applications }] }` | Lightweight summary with `total_applications` |
| `PATCH /api/tpo/jobs/{id}/manage/` | Transition `DRAFT→PUBLISHED→CLOSED→COMPLETED` | `200` `{ message, job_id, status, updated_at }` | Invalid transitions & post-publish form edits return `400` |
| `DELETE /api/tpo/jobs/{id}/manage/` | Draft with 0 applications | `200` `{ message }` (`400` if published or has apps) | Draft-only hard delete |
| `GET /api/tpo/jobs/{id}/applicants/` | Optional `reg_no`, `round_id`, `status` | `200` `{ job_id, company_name, job_title, total_applications, columns, rows }` | Dynamic columns; `null` vs `0`/`false` preserved |
| `PATCH /api/tpo/jobs/{id}/applicants/` | `{ reg_nos, status, round_id?, reject_remaining? }` | `200` `{ ..., updated_count, rejected_remaining_count }` or `400` `{ message, invalid_reg_nos }` | Atomic batch; `SELECTED` distinct from `PLACED` |
