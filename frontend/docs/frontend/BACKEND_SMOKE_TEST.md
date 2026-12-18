# Backend Integration Status & Smoke Test Checklist

Authoritative contract: [FRONTEND_INTEGRATION_GUIDE.md](./api/FRONTEND_INTEGRATION_GUIDE.md) (`origin/main` `9dbc21a`).

## Real vs Mocked Per Endpoint (`NEXT_PUBLIC_USE_MOCKS=false` vs `true`)

### Accounts (`/api/accounts/*`)
- `POST /api/accounts/signup/` — **REAL** (`200 { message }`; note Railway SMTP may time out in sandbox)
- `POST /api/accounts/login/` — **REAL** (`200 { token }` or `{ password_change_required: true, password_change_token, expires_in }`)
- `POST /api/accounts/change-password/` — **REAL** (Mode A `{ password_change_token, new_password }` & Mode B `{ current_password, new_password }`, replaces `atlantic_session`)
- `POST /api/accounts/logout/` — **REAL** (`200 { message }`)
- `POST /api/accounts/resetpw/` — **REAL** (`200 { message }`)
- `POST /api/accounts/validateotp/` — **REAL** (`200 { message }`)
- `POST /api/accounts/newpw/` — **REAL** (`200 { message }`)

### Biodata (`/api/biodata/*`)
- `GET / POST /api/biodata/personal/` — **REAL** (`aadhaar_no` & `pan_no` disabled/read-only masked in real mode)
- `GET / POST /api/biodata/academic/` — **REAL** (Semesters 1–5 active; Semester 6+ gated in real mode)
- `GET / POST / DELETE /api/biodata/qualifications/` — **REAL**
- `GET /api/biodata/degrees/` — **REAL**
- `GET /api/biodata/programs/` — **REAL**
- `GET / POST / DELETE /api/biodata/resumes/` — **REAL**
- `GET / POST /api/biodata/correction-requests/` — **REAL**

### Student Placements (`/api/placement/*`)
- `GET /api/placement/jobs/` — **REAL**
- `GET / POST /api/placement/jobs/{id}/apply/` — **REAL** (`403` carries `reasons[]`)
- `GET /api/placement/applications/` — **REAL**
- `GET / PATCH /api/placement/applications/{job_id}/` — **REAL** (`EDIT` & `WITHDRAW`)
- `GET / POST /api/placement/applications/{job_id}/updates/` — **REAL**
- `GET /api/placement/my-placements/` — **REAL**

### TPO Admin (`/api/tpo/*`)
- `POST /api/tpo/jobs/create/` — **REAL**
- `GET /api/tpo/jobs/` — **REAL**
- `GET / PATCH / DELETE /api/tpo/jobs/{id}/manage/` — **REAL** (includes `edit_allowed`, `edit_closes_at`, `edit_window_open`)
- `GET / PATCH /api/tpo/jobs/{id}/applicants/` — **REAL** (`SHORTLISTED`, `REJECTED`, `SELECTED`, `OFFER_DECLINED`)
- `POST /api/tpo/jobs/{id}/updates/` — **REAL**
- `GET / POST /api/tpo/jobs/{id}/placements/` — **REAL**
- `GET /api/tpo/correction-requests/` — **REAL**
- `GET / PATCH /api/tpo/students/{reg_no}/profile/` — **REAL**
- `POST /api/tpo/reports/` — **REAL**
- `POST /api/tpo/announcements/` — **REAL** (store-only)

### Dashboards (`/api/dash/*`)
- `GET /api/dash/student/` — **REAL**
- `GET /api/dash/tpo/` — **REAL**

### Gated / Mock-Only (`NEXT_PUBLIC_USE_MOCKS=true` only)
- File Upload (`/api/files/`), Notifications Feed (`/api/notifications/*`), Calendar (`/api/calendar/`), Support Tickets (`/api/support/requests/`), Placement Cycles (`/api/cycles/`), Legacy Offers (`/api/offers/*`), CGPA Excel Import (`/api/admin/imports/*`), Admin Students Directory (`/api/admin/students/`).
