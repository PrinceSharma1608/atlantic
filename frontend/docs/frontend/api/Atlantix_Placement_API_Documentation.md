# Atlantix — Placement & Recruitment API Documentation

**Document date:** 16 December 2026  
**Version:** 0.1 — development handoff  
**Audience:** Frontend developers, backend developers and integration testers  
**Scope:** The TPO and student recruitment APIs written during today's development session.

> This is a specification of the code provided in the development discussion, not a generated OpenAPI export or a report of successful live API tests. Verify the deployed URL prefix, generated Django model fields and JWT claims before integration. Examples use synthetic student records and illustrative job data.

---

## 1. Architecture and scope

Atlantix allows a TPO administrator to create a placement opportunity, configure eligibility and a dynamic application form, accept applications from eligible students, inspect applications in an Excel-compatible format, publish recruitment results round by round and eventually confirm placements.

| Layer | Responsibility |
|---|---|
| Frontend — TPO | Job creation form, dynamic field builder, application spreadsheet/grid, filters, Excel import/export and recruitment actions |
| Frontend — Student | Job browsing, application form rendering, eligibility feedback, read-only biodata and application submission |
| Django `tpo` app | TPO-only recruitment and job management endpoints |
| Django student placement app | Student-only job listing and application endpoints |
| `database/models.py` | Shared, generated ORM mappings for existing PostgreSQL tables |
| `services.py` | Business rules, validation, eligibility, JSON transformation and transactional writes |
| PostgreSQL (Neon) | Persistent jobs, applications and confirmed placement records |
| DRF + JWT | HTTP request/response handling and authentication |
| drf-spectacular | Swagger/OpenAPI documentation |

The examples use `/api/placement/` as the student URL prefix because that is the route supplied in the session. The actual Django app may be named `placements`; its Python package name does not need to match its URL prefix. Use the registered route in the project's main `urls.py`.

**HOD is not involved in this module.** TPO Admin is the only administrative role covered here.

### 1.1 Implementation inventory

Nine HTTP operations have been written across six URL patterns. A shared URL can support multiple HTTP methods.

| # | Actor | Method | Endpoint | APIView class |
|---:|---|---|---|---|
| 1 | TPO | POST | `/api/tpo/jobs/create/` | `CreateJobPosting` |
| 2 | TPO | GET | `/api/tpo/jobs/` | `ListJobPostings` |
| 3 | Student | GET | `/api/placement/jobs/` | `ListJobs` |
| 4 | Student | GET | `/api/placement/jobs/{job_id}/apply/` | `ApplyJob` |
| 5 | Student | POST | `/api/placement/jobs/{job_id}/apply/` | `ApplyJob` |
| 6 | TPO | GET | `/api/tpo/jobs/{job_id}/applicants/` | `JobApplicants` |
| 7 | TPO | PATCH | `/api/tpo/jobs/{job_id}/manage/` | `ManageJob` |
| 8 | TPO | DELETE | `/api/tpo/jobs/{job_id}/manage/` | `ManageJob` |
| 9 | TPO | PATCH | `/api/tpo/jobs/{job_id}/applicants/` | `JobApplicants` |

The eligibility checker, form validators and supporting services are internal functions, not separate HTTP endpoints. The `ManageJob` GET operation was discussed but has not been implemented. Additional-information, editing permissions, withdrawal, confirmed placement and student application tracking APIs are also pending.

## 2. Authentication and common conventions

### 2.1 Request headers

```http
Authorization: Bearer <access_token>
Content-Type: application/json
Accept: application/json
```

GET and DELETE requests do not need a JSON body. Authentication is through the existing JWT setup. The supplied APIViews use `JWTStatelessUserAuthentication` and `IsAuthenticated`.

| Actor | Authorization in the supplied code |
|---|---|
| TPO Admin | Token `role` must be `tpo`; token `user_id` is looked up in `Tpo.tpo_id`; database role must match `TPO Admin` case-insensitively. |
| Student | Token `role` must be `student`. `ApplyJob` additionally looks up an active student by registration number using the token `user_id` claim. |

The student job listing checks the JWT role but does not independently look up `is_active`. The `user_id` claim is an assumption made in the supplied code; if the existing JWT stores the registration number as `reg_no` or uses another claim for TPO ID, adapt the authentication helper accordingly. Never take the acting student or TPO identity from a client-submitted JSON body.

### 2.2 Common response codes

| Code | Meaning |
|---|---|
| 200 OK | Successful retrieval, update or draft deletion |
| 201 Created | Job or application successfully created |
| 400 Bad Request | Invalid payload, invalid status/round, invalid dates, closed application window, duplicate application or invalid recruitment stage |
| 401 Unauthorized | Missing, invalid or expired token under the configured JWT authentication |
| 403 Forbidden | Wrong role, inaccessible account or failure of student eligibility checks |
| 404 Not Found | Job does not exist, or is not visible to the requesting student |

Responses are JSON. The code currently uses a mixture of manually returned `message` objects and DRF exceptions, so error shapes are not fully uniform. For instance:

```json
{"message": "Applications are closed"}
```

```json
{"detail": "Job not found"}
```

```json
{
  "message": "You are not eligible for this job",
  "reasons": ["Minimum CGPA required: 8. Your CGPA: 7.5"]
}
```

Frontend error handling should accommodate `message`, `detail`, `reasons` and DRF validation error arrays. Do not treat every 403 as an expired login.

### 2.3 Data conventions

- Registration numbers are strings, not integers; the recruitment update API requires exactly ten ASCII digits.
- Job IDs, application IDs and round IDs are integers.
- Annual CTC is in INR, not LPA: `1800000` means ₹18 LPA. Monthly stipend, when confirmed later, is in INR/month.
- Send timestamps as ISO 8601 strings with timezone offsets, e.g. `2026-12-17T09:00:00+05:30`. The backend compares timezone-aware timestamps. Timezone display and exact Decimal serialization depend on DRF settings; examples are illustrative.
- JSON arrays have an intentional order where relevant: the order of `recruitment_timeline` defines round progression. Round IDs must remain stable and unique within a job.
- Fields that are omitted from optional eligibility criteria impose no restriction. Do not send `null` as an active numeric criterion; omit it instead.
- API endpoints currently return unpaginated lists. Pagination and large-export performance limits are not implemented.

## 3. Database reference

### 3.1 `job_postings`

| Column | Meaning |
|---|---|
| `job_id` | Primary key |
| `company_name`, `job_title`, `job_description` | Basic job information |
| `ctc` | Advertised annual CTC, nullable numeric (12,2) |
| `job_details` | JSON object with arbitrary descriptive details |
| `eligibility_criteria` | JSON object defining common eligibility criteria |
| `application_fields` | JSON array defining the original application form |
| `recruitment_timeline` | JSON array of ordered recruitment rounds |
| `updates` | JSON array of additional information requests (creation API initializes it to `[]`) |
| `opens_at`, `closes_at` | Application window |
| `status` | `DRAFT`, `PUBLISHED`, `CLOSED`, `COMPLETED` |
| `created_by` | Foreign key to TPO |
| `created_at`, `updated_at` | Timestamps |

### 3.2 `job_applications`

| Column | Meaning |
|---|---|
| `application_id` | Primary key |
| `job_id`, `reg_no` | Job and student references; pair is unique |
| `answers` | JSON object keyed by application field IDs; contains submitted answers and auto-filled biodata values at submission |
| `status` | Current application status |
| `current_round` | Current or last relevant round ID; nullable |
| `status_history` | JSON array of historical status events |
| `completed_updates` | JSON array of additional information request IDs completed by the student |
| `edit_allowed` | Whether TPO has unlocked editing; defaults to false |
| `applied_at`, `updated_at`, `withdrawn_at` | Application timestamps |

Application statuses:

| Status | Meaning |
|---|---|
| `APPLIED` | Application submitted, not yet shortlisted |
| `SHORTLISTED` | Shortlisted for the round identified by `current_round` |
| `REJECTED` | Rejected at the relevant recruitment stage |
| `WITHDRAWN` | Student withdrew; record is retained and prevents reapplication |
| `SELECTED` | Company has selected the candidate; placement is not yet confirmed |
| `PLACED` | Confirmed placement |
| `OFFER_DECLINED` | Offer declined |

Only `APPLIED`, `SHORTLISTED`, `REJECTED` and `SELECTED` are set by the APIs implemented in this document. The other statuses are part of the agreed schema and will be handled by subsequent endpoints.

### 3.3 `student_placements`

The authoritative source of confirmed placements and packages. Columns: `placement_id`, `reg_no`, `job_id`, `ctc`, `stipend`, `placement_details`, `placed_at`, `updated_at`. A student may have multiple placements across different jobs. A unique `(job_id, reg_no)` pair and composite foreign key link each placement to an existing application.

The eligibility service already reads this table. The API that creates confirmed placement records is pending. The job posting does not duplicate final results in a separate JSONB column.

---

## 4. Dynamic form and eligibility contract

These structures are shared by multiple APIs. The TPO frontend should generate them through forms, not require administrators to manually type JSON.

### 4.1 Dynamic job details

`job_details` is an arbitrary JSON object for descriptive information. Example:

```json
{
  "location": "Bangalore",
  "employment_type": "Full Time",
  "work_mode": "Hybrid",
  "service_agreement": "None"
}
```

Use the dedicated `ctc` field for the numerical salary comparison, not an arbitrary display label in `job_details`.

### 4.2 Eligibility criteria

| Key | Type | Accepted value / rule |
|---|---|---|
| `graduation_batches` | integer[] | Non-empty, unique graduation years, 2000–2100 |
| `eligible_degrees` | integer[] | Non-empty, unique existing degree IDs |
| `eligible_programs` | integer[] | Non-empty, unique existing program IDs |
| `min_cgpa` | number | 0–10 inclusive |
| `min_10th_percentage` | number | 0–100 inclusive |
| `min_12th_percentage` | number | 0–100 inclusive |
| `min_diploma_percentage` | number | 0–100 inclusive |
| `max_active_backlogs` | integer | Non-negative |
| `max_total_backlogs` | integer | Non-negative |
| `max_education_gap_years` | integer | Non-negative |
| `allow_lateral_entry` | boolean | False excludes lateral-entry students; true does not restrict them |
| `allow_placed_students` | boolean | Simple placed-student allow/deny rule |
| `placement_rule` | object | Advanced package or placement rule |

All keys are optional. Unknown criteria keys are rejected by the validator. `allow_placed_students` and `placement_rule` cannot both be supplied. Specialization-specific and per-program eligibility thresholds are not implemented in the current rules.

Example:

```json
{
  "graduation_batches": [2028],
  "eligible_programs": [1, 2, 3],
  "min_cgpa": 8,
  "min_10th_percentage": 75,
  "max_active_backlogs": 0,
  "placement_rule": {"type": "PACKAGE_MULTIPLIER", "value": 2}
}
```

All configured restrictions must be satisfied. Missing data for a required criterion generally fails eligibility. An empty criteria object does not enforce eligibility restrictions. The previously supplied diploma logic skips a missing diploma qualification for a known non-lateral-entry student; other missing configured qualification data causes rejection.

### 4.3 Dream package rules

| `placement_rule.type` | `value` | Effect for an already placed student |
|---|---|---|
| `UNPLACED_ONLY` | Omit | Reject |
| `ALLOW_ALL` | Omit | No placement-based restriction |
| `PACKAGE_MULTIPLIER` | Number ≥ 1 | New CTC ≥ highest confirmed CTC × value |
| `PACKAGE_INCREMENT` | Non-negative INR/year | New CTC ≥ highest confirmed CTC + value |
| `MINIMUM_PACKAGE` | Non-negative INR/year | New CTC ≥ value |

Unplaced students are not restricted by these placement rules; they must still satisfy the academic criteria. Package-based rules require a positive advertised CTC for publication. If a placed student has no recorded CTC, multiplier/increment checks fail because a comparison cannot be performed. Stipend is not used in these comparisons.

Examples with highest previous CTC ₹8 LPA:

| Rule | Offered CTC | Result of placement rule |
|---|---:|---|
| Multiplier 2 | ₹18 LPA | Pass |
| Multiplier 2 | ₹15 LPA | Fail (requires ₹16 LPA) |
| Increment 500000 | ₹13 LPA | Pass |
| Minimum package 1500000 | ₹14 LPA | Fail |

### 4.4 Application form configuration

`application_fields` is an ordered array. Each field needs a unique stable identifier and label. The backend supports two field sources.

**Biodata field:**

```json
{
  "id": "cgpa",
  "label": "CGPA",
  "source": "biodata",
  "field": "cgpa",
  "required": true
}
```

**Custom field:**

```json
{
  "id": "preferred_location",
  "label": "Preferred Location",
  "source": "custom",
  "type": "select",
  "options": ["Delhi", "Bangalore"],
  "required": true
}
```

| Property | Meaning |
|---|---|
| `id` | Unique stable field identifier; letters/underscore first, followed by letters, digits or underscores |
| `label` | Human-readable form label |
| `source` | `biodata` or `custom` (defaults to custom) |
| `field` | Existing biodata mapping key; required for biodata fields |
| `type` | Input type; required for custom fields, inferred for biodata by `ApplyJob` |
| `required` | Boolean; defaults to false |
| `options` | Non-empty array of unique text options for select/radio/multiselect |

Supported custom types and submission values:

| Type | JSON value |
|---|---|
| `text`, `textarea`, `tel` | String |
| `number` | JSON number (not a quoted numeric string or boolean) |
| `email` | Valid email string |
| `url` | Valid HTTP or HTTPS URL string |
| `date` | Date string, e.g. `2006-08-16` |
| `select`, `radio` | One configured option string |
| `multiselect` | Array of unique configured option strings |
| `checkbox`, `boolean` | `true` or `false` |

File uploads, advanced form dependencies and conditional questions are not implemented by these APIs.

The current biodata mapping allowlist consists of `reg_no`, `name`, `email`, `personal_email`, `phone_no`, `whatsapp_no`, `date_of_birth`, `gender`, `program_id`, `degree_id`, `degree_name`, `degree_code`, `specialization`, `mode`, `admission_year`, `graduation_year`, `cgpa`, `active_backlogs`, `total_backlogs`, `lateral_entry`, `education_gap_years`, `profile_verified`. Confirm each mapping against the actual database models. Qualification percentages are checked by eligibility but are not yet mapped as application-form biodata fields. Aadhaar and PAN are intentionally not available through this mapping.

**Biodata precedence:** A non-empty database value takes priority over submitted input, including any attempted override. Zero and false are valid existing values. Missing biodata can be entered for the application but is not written back to student biodata tables. `profile_verified` cannot be self-declared. Missing data used by a configured eligibility restriction cannot be bypassed by typing a value into the form, because eligibility is checked first.

### 4.5 Recruitment timeline

```json
[
  {"round_id": 10, "name": "DSA Assessment", "date": "2026-12-28"},
  {"round_id": 20, "name": "Group Discussion", "date": "2026-12-29"},
  {"round_id": 30, "name": "Technical Interview"},
  {"round_id": 40, "name": "HR Interview"}
]
```

Rounds are optional. IDs must be positive unique integers. Dates, if supplied, must be parseable dates or datetimes. Array order, not ID arithmetic, determines progression. A job can use different rounds and IDs from another job. Stable IDs are essential for application and history references.

### 4.6 Additional information requests

The planned `updates` structure is already read by the application form and TPO applicants APIs:

```json
[
  {
    "update_id": 1,
    "created_at": "2026-12-28T10:00:00+05:30",
    "fields": [
      {"id": "interview_city", "label": "Interview City", "source": "custom", "type": "select", "options": ["Delhi", "Jaipur"], "required": true}
    ]
  }
]
```

New applicants receive original and additional fields in one form, and completed update IDs are stored on submission. APIs to create these requests, notify existing applicants and submit missing answers have not yet been written. No separate update deadline has been agreed for the initial release.

---

## 5. API 1 — Create job posting

`POST /api/tpo/jobs/create/`  
**Class:** `CreateJobPosting` · **Actor:** TPO Admin · **Service:** `create_job_posting(data, tpo)`

Creates a new draft or directly publishes a fully configured job. The frontend is responsible for constructing dynamic JSON using the contracts in section 4.

### Request fields

| Field | Required? | Type / default |
|---|---|---|
| `company_name` | Yes | Non-empty string, max 255 characters |
| `job_title` | Yes | Non-empty string, max 255 characters |
| `job_description` | No | Text/null |
| `ctc` | Conditional | Non-negative numeric, max 12 digits and 2 decimal places; positive for published package-based rules |
| `job_details` | No | Object, `{}` |
| `eligibility_criteria` | No | Object, `{}` |
| `application_fields` | No | Array, `[]` |
| `recruitment_timeline` | No | Array, `[]` |
| `opens_at` | Required to publish | ISO datetime/null |
| `closes_at` | Required to publish | ISO datetime/null |
| `status` | No | `DRAFT` (default) or `PUBLISHED` |

Do not send generated job ID, creator, timestamps or updates; the backend initializes these. The current create service does not explicitly reject every unknown top-level key, but it only persists the fields it reads.

### Request example

```json
{
  "company_name": "Example Technologies",
  "job_title": "Software Development Engineer",
  "job_description": "Full-time software development role.",
  "ctc": 1800000,
  "job_details": {
    "location": "Bangalore",
    "employment_type": "Full Time",
    "work_mode": "Hybrid"
  },
  "eligibility_criteria": {
    "graduation_batches": [2028],
    "min_cgpa": 8,
    "max_active_backlogs": 0,
    "placement_rule": {"type": "PACKAGE_MULTIPLIER", "value": 2}
  },
  "application_fields": [
    {"id": "name", "label": "Student Name", "source": "biodata", "field": "name", "required": true},
    {"id": "cgpa", "label": "CGPA", "source": "biodata", "field": "cgpa", "required": true},
    {"id": "personal_email", "label": "Personal Email", "source": "biodata", "field": "personal_email", "required": true},
    {"id": "preferred_location", "label": "Preferred Location", "source": "custom", "type": "select", "options": ["Delhi", "Bangalore"], "required": true},
    {"id": "github_profile", "label": "GitHub Profile", "source": "custom", "type": "url", "required": false}
  ],
  "recruitment_timeline": [
    {"round_id": 10, "name": "DSA Assessment"},
    {"round_id": 20, "name": "Group Discussion"},
    {"round_id": 30, "name": "Technical Interview"},
    {"round_id": 40, "name": "HR Interview"}
  ],
  "opens_at": "2026-12-17T09:00:00+05:30",
  "closes_at": "2026-12-25T23:59:00+05:30",
  "status": "PUBLISHED"
}
```

Dates are illustrative; for live testing use an application deadline in the future.

### Success — 201

```json
{
  "message": "Job posting created successfully",
  "job_id": 1,
  "status": "PUBLISHED"
}
```

### Processing and frontend behavior

1. Validate administrator authentication and database role.
2. Validate required names, CTC, JSON types, dates and allowed initial status.
3. Validate eligibility values, referenced degrees/programs, form identifiers and options, and round definitions using `validate_job_configuration()`.
4. Publishing requires both dates and a future closing date; closing must be after opening. A future opening date is permitted.
5. Persist the job with creator from the authenticated TPO and `updates: []`.
6. On success, refresh the TPO job list or navigate to job management.

To save a basic draft, only company name and job title are required. The provided validators still validate any optional configuration supplied in a draft.

**Failures:** 400 for invalid configuration or dates, 403 for unauthorized actor, 401 for invalid token. The create service's description type validation is less strict than ManageJob PATCH; this is an integration-hardening item.

## 6. API 2 — List TPO job postings

`GET /api/tpo/jobs/`  
**Class:** `ListJobPostings` · **Actor:** TPO Admin · **Service:** `get_all_jobs()` in `tpo/services.py`

This is the lightweight administrative listing, not the detailed job dashboard. No request body or query parameters are defined.

### Success — 200

```json
{
  "total_jobs": 2,
  "jobs": [
    {
      "job_id": 2,
      "job_title": "Data Analyst",
      "company_name": "Example Analytics",
      "created_by": "Placement Administrator",
      "status": "DRAFT",
      "created_at": "2026-12-16T14:30:00+05:30",
      "total_applications": 0
    },
    {
      "job_id": 1,
      "job_title": "Software Development Engineer",
      "company_name": "Example Technologies",
      "created_by": "Placement Administrator",
      "status": "PUBLISHED",
      "created_at": "2026-12-16T13:30:00+05:30",
      "total_applications": 800
    }
  ]
}
```

### Behavior

- All jobs are returned, including drafts, newest creation date first.
- `created_by` is the creator's name, not ID.
- `total_applications` counts all retained application records, including rejected and withdrawn students; it is not the number currently participating.
- A job with no applications returns zero. No jobs returns `{"total_jobs":0,"jobs":[]}`.
- The status is the stored posting status, not automatically inferred from the deadline.

The frontend uses the job ID for management and applicant views. Do not expect CTC, eligibility criteria or recruitment statistics from this endpoint. Those were intentionally omitted from the administrative list.

## 7. API 3 — List student-visible jobs

`GET /api/placement/jobs/`  
**Class:** `ListJobs` · **Actor:** Student · **Service:** `get_all_jobs()` in the student app

Returns all non-draft jobs with their complete public posting configuration. Eligibility does not control visibility; all students can see the same jobs regardless of eligibility.

### Success — 200

```json
{
  "total_jobs": 1,
  "jobs": [
    {
      "job_id": 1,
      "company_name": "Example Technologies",
      "job_title": "Software Development Engineer",
      "job_description": "Full-time software development role.",
      "ctc": "1800000.00",
      "job_details": {"location": "Bangalore", "employment_type": "Full Time"},
      "eligibility_criteria": {"min_cgpa": 8, "max_active_backlogs": 0},
      "application_fields": [
        {"id": "cgpa", "label": "CGPA", "source": "biodata", "field": "cgpa", "required": true}
      ],
      "recruitment_timeline": [{"round_id": 10, "name": "DSA Assessment"}],
      "updates": [],
      "opens_at": "2026-12-17T09:00:00+05:30",
      "closes_at": "2026-12-25T23:59:00+05:30",
      "status": "PUBLISHED",
      "created_at": "2026-12-16T13:30:00+05:30",
      "updated_at": "2026-12-16T13:30:00+05:30",
      "is_application_open": true
    }
  ]
}
```

Example reflects a request made during the specified application window. Actual Decimal JSON serialization may be a number instead of a string, depending on renderer configuration.

### Visibility and application window

| Posting condition | Visible? | `is_application_open` |
|---|---|---|
| DRAFT | No | Not returned |
| PUBLISHED, before opening | Yes | False |
| PUBLISHED, during opening window | Yes | True |
| PUBLISHED, after deadline | Yes | False |
| CLOSED | Yes | False |
| COMPLETED | Yes | False |

`is_application_open` is true only when status is PUBLISHED, both timestamps exist and `opens_at <= now < closes_at`.

**Important:** This endpoint does not return personalized eligibility or whether the student has previously applied. Its `application_fields` contains the shared form definition, not student-specific prefilled answers. Clicking Apply should call API 4. An open application window does not guarantee eligibility.

## 8. API 4 — Load student application form

`GET /api/placement/jobs/{job_id}/apply/`  
**Class:** `ApplyJob.get()` · **Actor:** Active student · **Service:** `load_application_form(reg_no, job)`

Loads the configured form for the authenticated student. No request body is required. The registration number is derived from the token.

### Processing order

1. Authenticate the active student; reject other roles.
2. Fetch the visible job (no draft access).
3. Call `require_eligibility()` before loading student form data. If eligibility fails, return 403 and no form.
4. Fetch biodata from the existing student, personal and academic tables.
5. Combine original form fields with any additional information fields stored in `updates`.
6. For each field, return its configuration, resolved type, existing value and `readonly` flag.
7. Look for an existing application and report the current application status. For existing applications the current implementation makes all fields read-only and uses stored answers where available.
8. Return `can_apply` according to the application window and whether an application already exists.

### Success — 200

```json
{
  "job_id": 1,
  "company_name": "Example Technologies",
  "job_title": "Software Development Engineer",
  "is_eligible": true,
  "is_application_open": true,
  "already_applied": false,
  "application_status": null,
  "can_apply": true,
  "application_fields": [
    {
      "id": "name", "label": "Student Name", "source": "biodata", "field": "name",
      "type": "text", "required": true, "value": "Example Student", "readonly": true
    },
    {
      "id": "cgpa", "label": "CGPA", "source": "biodata", "field": "cgpa",
      "type": "number", "required": true, "value": "9.17", "readonly": true
    },
    {
      "id": "personal_email", "label": "Personal Email", "source": "biodata", "field": "personal_email",
      "type": "email", "required": true, "value": null, "readonly": false
    },
    {
      "id": "preferred_location", "label": "Preferred Location", "source": "custom",
      "type": "select", "options": ["Delhi", "Bangalore"], "required": true,
      "value": null, "readonly": false
    }
  ]
}
```

### Frontend rendering

Render each field according to `type`, `label`, `options` and `required`. Prepopulate using `value`. Disable edits to fields with `readonly: true`, including values equal to 0 or false. Collect user input for editable fields. Use field `id` as the answer key, never the label or array position.

Enable the submit button only if `can_apply` is true. If an existing application is present, show its status and do not allow another submission. Even when the job is closed or already applied, the current GET can return form data for an eligible student with `can_apply: false`.

A biodata field such as CGPA can be represented as a decimal string in `value`. The frontend should display it correctly; it need not submit this read-only value.

### Ineligible — 403

```json
{
  "message": "You are not eligible for this job",
  "reasons": [
    "Minimum CGPA required: 8. Your CGPA: 7.5",
    "Minimum eligible package: 16.00 LPA. Offered package: 12.00 LPA"
  ]
}
```

Show the reasons to the student. Do not render or submit the form. A job may be visible in the listing even when this endpoint denies access.

**Other failures:** 404 for absent/draft job, 403 for wrong role or inactive student, 400 for duplicate/invalid configured form identifiers caught by service. This API is not the eventual dedicated application-history or editing endpoint.

## 9. API 5 — Submit student application

`POST /api/placement/jobs/{job_id}/apply/`  
**Class:** `ApplyJob.post()` · **Actor:** Active student · **Service:** `submit_application(reg_no, job_id, submitted_answers)`

### Request example

```json
{
  "answers": {
    "personal_email": "student@example.com",
    "preferred_location": "Bangalore",
    "github_profile": "https://github.com/example-student"
  }
}
```

The `answers` object uses configured field IDs. The frontend may omit read-only fields. The backend supplies existing biodata itself. Optional omitted answers become `null` when no database value exists. Unknown answer keys are ignored by the field-by-field merge, rather than persisted.

### Processing order

1. Verify student identity and active account.
2. Open a database transaction and lock the job record.
3. Fetch the visible job and independently recheck current eligibility (GET is not trusted as evidence).
4. Verify that the job is accepting applications and is inside its application window.
5. Reject any pre-existing application for the same job and student, regardless of status.
6. Validate that `answers` is an object; load fresh database biodata and the configured fields.
7. For each field, use non-empty database biodata when available. Otherwise validate submitted custom/missing values. Ignore attempted overrides of existing biodata.
8. Save `answers`, `APPLIED`, `current_round: null`, the first history event, completed update IDs and timestamps.
9. Commit the transaction and return the application ID.

### Override protection example

Submitted input:

```json
{
  "answers": {
    "name": "Different Name",
    "cgpa": 10,
    "personal_email": "student@example.com",
    "preferred_location": "Bangalore"
  }
}
```

If stored biodata contains `Example Student` and `9.17`, actual stored answers will be:

```json
{
  "name": "Example Student",
  "cgpa": "9.17",
  "personal_email": "student@example.com",
  "preferred_location": "Bangalore",
  "github_profile": null
}
```

This example assumes all five fields belong to the job form. Existing database values take priority silently. Missing values entered here do not update the biodata tables.

### Success — 201

```json
{
  "message": "Application submitted successfully",
  "application_id": 1,
  "job_id": 1,
  "status": "APPLIED",
  "applied_at": "2026-12-17T10:30:00+05:30"
}
```

Initial history record:

```json
[
  {
    "status": "APPLIED",
    "round_id": null,
    "timestamp": "2026-12-17T10:30:00+05:30",
    "performed_by": "2427030001"
  }
]
```

`edit_allowed` is initialized to false. Initial submission sets `completed_updates` to IDs of update definitions included in the form. The same student cannot apply again after withdrawal or rejection because the retained record and unique database constraint prevent duplicate applications.

### Failure scenarios

| Condition | HTTP code | Example message |
|---|---:|---|
| Ineligible | 403 | You are not eligible for this job (with reasons) |
| Job missing/draft | 404 | Job not found |
| Application window closed | 400 | Applications are closed |
| Duplicate application | 400 | You have already applied for this job |
| Required input missing | 400 | Preferred Location is required |
| Wrong dropdown value | 400 | Invalid option for Preferred Location |
| Invalid answer type | 400 | Field must be a number / valid email / valid URL, etc. |

The frontend should prevent accidental double clicks, show field-level feedback where possible, and refresh state after successful submission. Backend rechecking is authoritative.

---

## 10. API 6 — Retrieve job applicants (Excel-ready JSON)

`GET /api/tpo/jobs/{job_id}/applicants/`  
**Class:** `JobApplicants.get()` · **Actor:** TPO Admin · **Service:** `get_job_applicants(job_id, reg_no=None, round_id=None, status=None)`

Returns a spreadsheet-compatible data structure containing one row per matching application and one column per standard field or dynamic form answer. The API does not generate an XLSX file.

### Optional query parameters

| Parameter | Type | Behavior |
|---|---|---|
| `reg_no` | string | Filter to one registration number |
| `round_id` | integer | Filter to applications whose current round matches this job's valid round ID |
| `status` | string | Filter to a valid application status; case-insensitive input |

All filters are combined using AND. No filters returns all applicants, including withdrawn, rejected and selected students. A non-matching registration number returns an empty row list, not 404. The round filter refers to `current_round`, not historical participation. Invalid round IDs or statuses return 400.

### Example requests

```http
GET /api/tpo/jobs/1/applicants/
GET /api/tpo/jobs/1/applicants/?round_id=20
GET /api/tpo/jobs/1/applicants/?round_id=20&status=SHORTLISTED
GET /api/tpo/jobs/1/applicants/?round_id=10&status=REJECTED
GET /api/tpo/jobs/1/applicants/?reg_no=2427030001
```

### Success — 200

```json
{
  "job_id": 1,
  "company_name": "Example Technologies",
  "job_title": "Software Development Engineer",
  "total_applications": 2,
  "columns": [
    {"key": "application_id", "label": "Application ID"},
    {"key": "reg_no", "label": "Registration Number"},
    {"key": "name", "label": "Student Name"},
    {"key": "status", "label": "Status"},
    {"key": "current_round", "label": "Current Round"},
    {"key": "applied_at", "label": "Applied At"},
    {"key": "answer_cgpa", "label": "CGPA"},
    {"key": "answer_preferred_location", "label": "Preferred Location"}
  ],
  "rows": [
    {
      "application_id": 1,
      "reg_no": "2427030001",
      "name": "Example Student A",
      "status": "SHORTLISTED",
      "current_round": "Group Discussion",
      "applied_at": "2026-12-17T10:30:00+05:30",
      "answer_cgpa": "9.17",
      "answer_preferred_location": "Bangalore"
    },
    {
      "application_id": 2,
      "reg_no": "2427030002",
      "name": "Example Student B",
      "status": "SHORTLISTED",
      "current_round": "Group Discussion",
      "applied_at": "2026-12-17T10:35:00+05:30",
      "answer_cgpa": "8.50",
      "answer_preferred_location": "Delhi"
    }
  ]
}
```

This is a reduced example for a job with two configured form fields. The actual response includes all original and additional field definitions and historical answer keys found among the returned applications.

### Column generation rules

- Standard columns are always present: application ID, registration number, student name, status, current round and applied time.
- Each configured field becomes `answer_<field_id>` with its human-readable label. The prefix prevents collisions with standard columns.
- Additional fields in `updates` appear as columns even if students have not answered them yet.
- Historical answer keys from the matching application records are retained, even if the original definition is absent; the key becomes the fallback label.
- Missing answers are `null`. The `current_round` cell contains the round name (or null), not the numeric ID. Round filtering still requires the ID from the configured timeline.
- Dynamic answer values come from the submitted application snapshot. The standard student name comes from the current student table.
- `total_applications` is the number of returned rows after filtering, not the total unfiltered applicants for the job.

### Frontend table/export behavior

1. Build the grid headers from `columns`, in array order.
2. For each row, read cells using the corresponding column `key`.
3. Display `null` as an empty cell; preserve zero and false as actual values.
4. Convert arrays/objects to readable strings for Excel (e.g. join multiselect answers or serialize JSON).
5. Keep registration numbers as text; avoid spreadsheet auto-formatting.
6. Export using a frontend spreadsheet library if an XLSX download is needed. Treat user-entered text as literal cells; guard against spreadsheet formula injection when exporting CSV or formulas-capable cells.
7. Render round/status filter controls. Use round IDs from the job timeline, not names or list indexes.

Example mapping (JavaScript):

```javascript
const headers = response.columns.map(column => column.label);
const rows = response.rows.map(row =>
  response.columns.map(column => {
    const value = row[column.key];
    if (value === null || value === undefined) return "";
    if (Array.isArray(value) || typeof value === "object") {
      return JSON.stringify(value);
    }
    return value;
  })
);
// Pass [headers, ...rows] to the chosen spreadsheet export library.
// Enforce text cells and sanitize potentially formula-like values for export.
```

This endpoint does not return per-applicant status history or editing permissions; those require future detail/management functionality. It is intentionally an applicant table/export endpoint.

---

## 11. API 7 — Manage job posting

`PATCH /api/tpo/jobs/{job_id}/manage/`  
**Class:** `ManageJob.patch()` · **Actor:** TPO Admin · **Service:** `manage_job(job_id, data)`

Updates an existing job. The same PATCH method is used for editing, publishing, closing, reopening and completing recruitment. No separate action endpoints are required.

### Editable fields

`company_name`, `job_title`, `job_description`, `ctc`, `job_details`, `eligibility_criteria`, `application_fields`, `recruitment_timeline`, `opens_at`, `closes_at`, `status`.

Only send properties that should change. JSON objects and arrays supplied in a PATCH replace the corresponding entire stored field; the service does not perform a deep JSON merge. Unknown top-level fields and empty request bodies return 400. Creator, generated IDs, timestamps and `updates` cannot be modified through this operation.

### 11.1 Edit job details

```json
{
  "job_title": "Software Development Engineer I",
  "ctc": 2000000,
  "job_details": {"location": "Bangalore", "employment_type": "Full Time", "work_mode": "Hybrid"}
}
```

Existing eligibility criteria, application fields and other omitted properties remain unchanged. Updated job configuration is validated using the same validators as job creation.

### 11.2 Publish a draft

```json
{
  "status": "PUBLISHED",
  "opens_at": "2026-12-17T09:00:00+05:30",
  "closes_at": "2026-12-25T23:59:00+05:30"
}
```

If dates were already saved on the draft, only `status` is necessary. Both dates must exist; the deadline must be in the future and after the opening date. Publishing can precede the opening time. Students will see the posting but cannot apply until the opening time.

### 11.3 Close applications

```json
{"status": "CLOSED"}
```

Stops new submissions immediately. Existing applications and their history remain intact. TPO can continue recruitment while the job is CLOSED. The student listing still includes the job.

### 11.4 Reopen a closed job

```json
{
  "status": "PUBLISHED",
  "closes_at": "2027-01-05T23:59:00+05:30"
}
```

A new deadline is required and must extend the previous deadline and be in the future. The opening date must still be valid, or it may be supplied as part of the PATCH. Previously applied students cannot reapply, including withdrawn or rejected students. Other eligible students can apply during the reopened window.

### 11.5 Complete recruitment

```json
{"status": "COMPLETED"}
```

Only a CLOSED job may transition to COMPLETED. This does not itself mark students selected or placed. Placement confirmation will be a separate operation. The supplied service does not verify that all applicants have terminal outcomes before completing a job; the frontend should not use completion prematurely.

### Allowed job status transitions

| Existing status | Allowed target statuses |
|---|---|
| DRAFT | DRAFT, PUBLISHED |
| PUBLISHED | PUBLISHED, CLOSED |
| CLOSED | CLOSED, PUBLISHED, COMPLETED |
| COMPLETED | COMPLETED |

The lifecycle is DRAFT → PUBLISHED → CLOSED → COMPLETED, with a CLOSED → PUBLISHED reopening path. The existing service does not automatically change PUBLISHED to CLOSED after expiry. The actual application window becomes closed because of the timestamp comparison. TPO can close the posting explicitly.

### Editing restrictions

- Original application fields may be changed while the job is a draft. After publication, changing the original form definition is rejected. Additional questions will use `JobUpdates` (pending implementation).
- Recruitment rounds referenced by current applications or historical status events cannot be removed. IDs must remain stable. The current code does permit renaming and reordering existing rounds; reordering after recruitment begins should be avoided because it changes progression semantics.
- Editing eligibility does not automatically re-evaluate or remove existing applications. It applies to future eligibility checks.
- COMPLETED cannot transition to another status. The current service still permits ordinary metadata edits where other validation allows them; it is not a fully immutable state.
- Existing applicant records are not deleted or reset by this operation.

### Success — 200

```json
{
  "message": "Job updated successfully",
  "job_id": 1,
  "status": "CLOSED",
  "updated_at": "2026-12-26T09:00:00+05:30"
}
```

### Failures

400 for invalid request data, forbidden status transition, invalid salary/configuration, missing or expired publication dates, non-extended reopening deadline, original form mutation after publication, or removal of used recruitment rounds. 403 for unauthorized actor; 404 for unknown job.

Refresh the administrative job list after success. A TPO-specific GET endpoint to load full configuration for pre-filling the edit form has been discussed but is not written yet. Do not assume that `GET /manage/` is already available.

## 12. API 8 — Delete a draft job

`DELETE /api/tpo/jobs/{job_id}/manage/`  
**Class:** `ManageJob.delete()` · **Actor:** TPO Admin · **Service:** `delete_job(job_id)`

No request body. Permanently removes a job only if its status is DRAFT and it has no application records. A transaction locks the job before checking and deleting it.

### Success — 200

```json
{"message": "Draft job deleted successfully"}
```

### Failures

| Condition | HTTP code |
|---|---:|
| Job is not a draft | 400 |
| Job contains applications | 400 |
| Unknown job | 404 |
| Unauthorized actor | 403 |

Frontend: show a confirmation dialog before deleting, then refresh the listing. This is a hard delete of an unused draft, not a mechanism for closing recruitment or deleting student applications.

---

## 13. API 9 — Publish round shortlists and recruitment results

`PATCH /api/tpo/jobs/{job_id}/applicants/`  
**Class:** `JobApplicants.patch()` · **Actor:** TPO Admin · **Service:** `update_job_applicants(job_id, data, tpo_id)`

The core recruitment operation. TPO can update an individual candidate, manually select multiple candidates, or import a spreadsheet containing registration numbers. All three use exactly the same JSON request.

There is no separate file upload endpoint and the Excel file itself is not stored on the server. Publishing results means the application's status and history are written immediately; automatic email/push notifications are not implemented by this API.

### 13.1 Request fields

| Field | Required? | Type / default |
|---|---|---|
| `reg_nos` | Yes | Non-empty array of ten-digit registration number strings; duplicate input values are deduplicated |
| `status` | Yes | `SHORTLISTED`, `REJECTED` or `SELECTED` |
| `round_id` | Conditional | Integer or null; target round for SHORTLISTED, source/current round for REJECTED; optional last-round ID for SELECTED |
| `reject_remaining` | No | Boolean, defaults to false |

Other application statuses cannot be assigned using this API. In particular, `PLACED` requires the pending placement confirmation API. `edit_allowed` cannot be changed here yet; that behavior was discussed but not implemented in the latest PATCH code.

### 13.2 Recruitment stage rules

The source stage is derived from the requested status and the ordered `recruitment_timeline`.

| Operation | Eligible source stage | Result for listed students |
|---|---|---|
| Shortlist for first round | `APPLIED`, current round null | `SHORTLISTED`, first round ID |
| Shortlist for later round | `SHORTLISTED`, immediately preceding round ID | `SHORTLISTED`, requested round ID |
| Reject before first round | `APPLIED`, current round null | `REJECTED`, round null |
| Reject during a round | `SHORTLISTED`, supplied current round ID | `REJECTED`, same round ID |
| Final selection with rounds | `SHORTLISTED`, last round ID | `SELECTED`, last round ID |
| Final selection without rounds | `APPLIED`, current round null | `SELECTED`, round null |

A job must be PUBLISHED or CLOSED to update recruitment outcomes. Direct round skipping is not allowed. Students who are withdrawn, already rejected, selected, placed or at an unrelated stage are not source candidates. If any listed registration number is not in the required source stage, the entire operation fails; it is not a partial success.

For example, with round IDs `[10, 20, 30, 40]`, targeting 30 requires candidates currently SHORTLISTED at 20. Numeric subtraction such as `30 - 1` must not be used.

### 13.3 Shortlist for the first recruitment round

Suppose 800 students applied and 400 are selected for the DSA assessment. The frontend sends all 400 registration numbers (a small illustrative subset is shown below).

```json
{
  "reg_nos": ["2427030001", "2427030002", "2427030003"],
  "status": "SHORTLISTED",
  "round_id": 10,
  "reject_remaining": true
}
```

Listed students transition APPLIED → SHORTLISTED at round 10. Other candidates currently APPLIED with a null round are rejected, because the flag is true. Already withdrawn or unrelated-stage students are not changed.

### 13.4 Publish the results of Round 1 and shortlist for Round 2

```json
{
  "reg_nos": ["2427030001", "2427030002"],
  "status": "SHORTLISTED",
  "round_id": 20,
  "reject_remaining": true
}
```

The listed students progress from round 10 to round 20. All remaining students currently SHORTLISTED for round 10 become REJECTED with `current_round: 10`. This preserves the stage at which they were eliminated. Students already at round 20 or other stages are untouched.

To identify candidates before importing Round 1 results:

```http
GET /api/tpo/jobs/1/applicants/?round_id=10&status=SHORTLISTED
```

To view candidates who progressed after publishing:

```http
GET /api/tpo/jobs/1/applicants/?round_id=20&status=SHORTLISTED
```

### 13.5 Reject an individual candidate during a round

```json
{
  "reg_nos": ["2427030002"],
  "status": "REJECTED",
  "round_id": 20
}
```

Only that candidate is rejected, provided they are currently shortlisted for round 20. `reject_remaining: true` is invalid with an explicit REJECTED operation. Omit `round_id` or set it to null to reject students directly from APPLIED.

### 13.6 Final company selection

```json
{
  "reg_nos": ["2427030001"],
  "status": "SELECTED",
  "reject_remaining": true
}
```

The service derives the final source stage from the last configured round. No round ID is required for final selection. If it is supplied, it must match the final round (or be null for a job without rounds). When the flag is true, other remaining candidates at that source stage are rejected.

`SELECTED` means the company chose the student. It does **not** mean the student accepted the offer or is confirmed placed. Do not create a package entry or count it as a confirmed placement from this response. The upcoming `PlacementResults` API will perform confirmation and store the actual package.

### 13.7 Optional rejection of remaining candidates

| Flag | Effect |
|---|---|
| Omitted or false | Update only listed candidates; all other candidates remain unchanged |
| true | Update listed candidates and reject unlisted candidates in the derived source stage |

This is deliberately not a global job-wide rejection. When progressing from round 20 to 30, only candidates still shortlisted at round 20 are considered for automatic rejection. Candidates at other stages and withdrawn students remain unaffected.

The request must contain at least one registration number. To reject everyone when nobody qualifies, send all relevant source candidates explicitly with `status: REJECTED`; an empty shortlist is deliberately not accepted. For segmented publication, keep `reject_remaining: false` until all intended qualifying candidates have been processed. Once a student is advanced, resubmitting that same student in a later batch targeting the same round will fail the source-stage validation.

### Success — 200

Example after publishing the group discussion shortlist:

```json
{
  "message": "Recruitment results published successfully",
  "job_id": 1,
  "status": "SHORTLISTED",
  "round_id": 20,
  "round_name": "Group Discussion",
  "updated_count": 2,
  "rejected_remaining_count": 1,
  "updated_students": ["2427030001", "2427030002"],
  "rejected_students": ["2427030003"]
}
```

For explicit REJECTED requests, `updated_count` includes the explicitly rejected candidates; `rejected_remaining_count` counts only automatic rejection. `round_name` is null when no round applies. In a final selection operation with rounds, the returned round is the last round.

### Invalid candidate list — 400

```json
{
  "message": "Some students do not belong to the required recruitment stage",
  "invalid_reg_nos": ["2427030999"]
}
```

No changes should be committed in this case. Remove invalid entries or correct the selected recruitment stage and retry. This is also how a retry of an already advanced candidate may be rejected: the update is not designed to be idempotent across state changes.

### 13.8 History and atomic writes

Each successful transition appends an event to the existing `status_history`. Example for a single candidate:

```json
[
  {"status": "APPLIED", "round_id": null, "timestamp": "2026-12-17T10:30:00+05:30", "performed_by": "2427030001"},
  {"status": "SHORTLISTED", "round_id": 10, "timestamp": "2026-12-26T10:00:00+05:30", "performed_by": 1, "performed_by_role": "tpo"},
  {"status": "SHORTLISTED", "round_id": 20, "timestamp": "2026-12-28T16:00:00+05:30", "performed_by": 1, "performed_by_role": "tpo"},
  {"status": "REJECTED", "round_id": 20, "timestamp": "2026-12-29T16:00:00+05:30", "performed_by": 1, "performed_by_role": "tpo"}
]
```

The backend locks the job and matching candidate records, validates the complete input list and then uses a bulk update inside a transaction. This keeps current status, round and history consistent within this operation. Rejecting also revokes the existing `edit_allowed` flag. The `status_history` is preserved even though `status` and `current_round` are overwritten.

### 13.9 Excel-to-JSON workflow

Suggested frontend import flow:

1. TPO selects the job and the source recruitment stage. Retrieve matching applicants using API 6.
2. TPO uploads an Excel file to the browser, or selects applicants directly from the grid.
3. Parse the sheet locally and map its registration number column. Normalize registration numbers to text, validate their format, deduplicate and show a preview. Report blank, invalid or unexpected cells rather than silently guessing registration numbers.
4. TPO chooses the target status and, if applicable, the target round. For final selection use SELECTED.
5. If automatic rejection is requested, show a confirmation with the target stage, selected count and expected number of other candidates affected. Keep the flag off by default.
6. Send `reg_nos`, `status`, `round_id` and `reject_remaining` as JSON to the PATCH endpoint.
7. On HTTP 200, show the actual backend counts and refresh the applicant grid. On HTTP 400, show invalid entries and do not claim any changes were applied.

Illustrative frontend request construction after validated Excel parsing:

```javascript
const payload = {
  reg_nos: [...new Set(validatedRegistrationNumbers)],
  status: "SHORTLISTED",
  round_id: nextRoundId,
  reject_remaining: false
};

const response = await fetch(`/api/tpo/jobs/${jobId}/applicants/`, {
  method: "PATCH",
  headers: {
    Authorization: `Bearer ${accessToken}`,
    "Content-Type": "application/json"
  },
  body: JSON.stringify(payload)
});
const result = await response.json();
if (!response.ok) {
  // Display result.message, result.detail or validation fields.
} else {
  // Display result.updated_count and result.rejected_remaining_count.
  // Refresh the grid from the GET endpoint.
}
```

The Excel parser, browser controls and spreadsheet rendering are frontend implementation tasks, not part of the Django APIs supplied so far.

---

## 14. End-to-end integration workflow

### 14.1 Job creation and discovery

1. TPO logs in using the existing accounts module and receives an access token.
2. The administrative frontend calls API 2 to show existing jobs.
3. TPO configures company details, eligibility, optional dynamic questions and ordered rounds.
4. API 1 creates the job as DRAFT or PUBLISHED. If saved as a draft, API 7 publishes it later.
5. A student logs in and calls API 3. The job is visible once published, regardless of individual eligibility.

### 14.2 Application

1. The student selects Apply on a visible job.
2. API 4 independently checks eligibility. A 403 means display the reasons, not the form.
3. If eligible, render the returned dynamic form with locked existing biodata and editable missing/custom values. Check `can_apply`.
4. Send the editable answers to API 5. The backend rechecks eligibility, dates, duplicates and answers, then saves the application.
5. Display confirmation after HTTP 201. Do not allow repeated application attempts. The student's dedicated MyApplications screen requires a pending endpoint.

### 14.3 Recruitment administration

1. TPO calls API 6 to retrieve all applications and their dynamic fields in a grid or Excel export.
2. TPO may close the job via API 7 when applications finish, or extend/reopen a closed job if necessary.
3. TPO selects the first-round candidates from APPLIED and uses API 9 to shortlist them.
4. For each later round, TPO retrieves the previous-round shortlist using API 6, imports/selects successful candidates, and publishes the next shortlist using API 9. The optional rejection flag controls remaining candidates.
5. After the last round, API 9 publishes SELECTED results. This is not placement confirmation.
6. Once the future placement confirmation operation exists, record actual CTC/stipend in `student_placements` and update the application to PLACED in one transaction. Then complete the recruitment via API 7 when appropriate.

### 14.4 Worked example: 800 applicants

| Event | Request target | Flag | Students advanced | Students rejected from source |
|---|---|---|---:|---:|
| Initial shortlisting | SHORTLISTED, round 10 | true | 400 | 400 |
| DSA results | SHORTLISTED, round 20 | true | 250 | 150 |
| GD results | SHORTLISTED, round 30 | true | 100 | 150 |
| Technical results | SHORTLISTED, round 40 | true | 40 | 60 |
| HR results | SELECTED | true | 25 | 15 |

Assumes no withdrawals, later applications or segmented results. Final outcome: 25 selected and 775 rejected. Confirmed placements are not automatically 25; actual acceptance/confirmation must be recorded separately. If some candidates withdraw or the reject flag is false, the counts will differ.

## 15. Frontend implementation checklist

| Screen / feature | APIs | Required behavior |
|---|---|---|
| TPO job list | 2 | Render only lightweight summary fields; refresh after management changes |
| TPO job creation | 1 | Dynamic fields, eligibility and round builder; draft/publish controls; valid JSON types |
| TPO job management | 7, 8 | Partial edits, lifecycle actions, draft-only delete; confirm destructive actions |
| Student jobs page | 3 | Display visible jobs; distinguish open window from eligibility |
| Student application form | 4, 5 | Eligibility check, readonly fields, typed inputs, submit once, display errors |
| TPO applicants grid | 6 | Build columns dynamically, render null/false/zero correctly, filters, spreadsheet export |
| Round management | 6, 9 | Correct source stage, stable round IDs, Excel preview, optional rejection confirmation |
| Final selection | 9 | Distinguish SELECTED from PLACED |
| Application history and updates | Pending | Do not assume the proposed endpoints exist |

For job editing, the frontend still needs a way to load full admin job configuration. The TPO list intentionally does not return it, and the proposed ManageJob GET operation is pending. Round names/IDs for TPO filters should be loaded from a trusted job configuration source; do not infer IDs from row labels.

## 16. Remaining APIs and agreed behavior

The following are planned, not implemented by the code covered in this document. Names are working conventions; final routes should be verified when each API is written.

| Actor | API class | Method | Functionality |
|---|---|---|---|
| TPO | ManageJob | GET | Full job details and recruitment statistics; optional/deferred as discussed |
| TPO | JobApplicants or separate permission handler | PATCH | Allow/revoke application editing for selected students (not part of current recruitment PATCH) |
| TPO | JobUpdates | GET | View additional field requests and completion status |
| TPO | JobUpdates | POST | Add additional information requests to a published job |
| TPO | PlacementResults | GET | Retrieve confirmed placements and actual packages |
| TPO | PlacementResults | POST | Confirm placements individually or in bulk; write student_placements and update status atomically |
| Student | MyApplications | GET | List the student's submitted applications |
| Student | ManageApplication | GET | View stored answers and complete recruitment history |
| Student | ManageApplication | PATCH | Modify custom answers when TPO permits |
| Student | ManageApplication | DELETE or dedicated withdrawal action | Soft withdrawal; retain record and prohibit reapplication |
| Student | ApplicationUpdates | GET | Retrieve pending additional information requests |
| Student | ApplicationUpdates | POST | Fill only requested new fields, merge answers and mark update completed |
| Student | MyPlacements | GET | View confirmed placement records and packages |

Agreed rules for future updates: original answers stay locked unless explicitly unlocked, existing biodata remains authoritative, completed update IDs prevent repeat prompts, and rejected/withdrawn students should not be asked to complete new requests. Pending updates should be checked at login/dashboard refresh, but this lookup and notification integration have not been implemented. No separate update deadlines are needed in the initial version.

The subsequent development phases (student/document verification, TPO dashboard and reports) are outside the current job management API scope.

---

## 17. Integration verification and known limitations

These points should be checked before treating this specification as a production-ready API contract.

| Area | Verification or limitation |
|---|---|
| ORM model names | Confirm `JobPostings`, `JobApplications`, `StudentPlacements`, `StudentPersonal`, `StudentAcademics`, `StudentQualifications`, `Degrees`, `Programs`, `Students`, `Tpo` against the actual `inspectdb` output. |
| ORM foreign keys | Verify `reg_no`, `reg_no_id`, `job_id`, `created_by`, `program`, `program__degree` relationship names. Do not infer solely from the database column name. |
| JWT | Confirm actual token claim for student registration number and TPO ID. Check token settings, role casing and database role spelling. |
| CGPA | The supplied eligibility function reads `academic.cgpa`. If CGPA is calculated from stored semester results rather than stored in this model, integrate the actual CGPA service instead. |
| Qualifications | Verify qualification type codes `CLASS_10`, `CLASS_12`, `DIPLOMA`, and the percentage field against the database. |
| Biodata | Confirm mapping of personal and academic fields. A misspelled attribute can be treated as missing by `getattr`, potentially exposing an unintended editable field. Use a verified allowlist and test source mappings. |
| Missing biodata | Input is only type-validated, not fully range-validated or verified against authoritative records. Do not treat manually entered academic or verification data as validated university information. Eligibility is still based on database records. |
| Published configurations | Forms are locked after publication; additional fields require the pending JobUpdates API. Cross-update uniqueness and validation must be enforced when that API is built. |
| Round changes | The supplied management service blocks removing used round IDs but permits reordering/renaming. Freeze or explicitly validate ordering once recruitment begins to prevent inconsistent progression. |
| Completion | Current completion does not require all applicants to have terminal outcomes, and completed metadata can still be edited. Confirm desired rules before release. |
| Application status | Job deadlines close the application window but do not automatically update the stored posting status. No scheduler is implemented in the supplied recruitment APIs. |
| Result publication | Can run for PUBLISHED jobs while applications are open. TPO should normally close the application window before publishing results, unless intentionally processing applications in batches. |
| Withdrawal/editing | Schema supports these states, but the endpoints do not exist yet. Future mutations should use compatible transactions and lock ordering. |
| Authentication/authorization | The list endpoint for students checks role only; apply checks an active student record. Review token revocation, role consistency and authorization across all operations. |
| Error schema | DRF exceptions and custom responses are mixed. Standardize errors before building strict client types. |
| API schema | Swagger currently uses generic `OpenApiTypes.OBJECT` declarations; field-level request/response schemas are not fully described in generated OpenAPI. This document provides those details manually. |
| Performance | Lists and applicant exports are unpaginated; candidate operations lock a job and relevant records. Load test large applicant lists and batch updates. |
| Privacy | Applicant spreadsheets contain student information. Restrict to authorized TPO staff, avoid logging sensitive answers or JWTs, and handle exports securely. |
| Integration tests | No live database, repository files, Swagger results or deployed server were inspected for this document. The supplied code is not verified as executed successfully. |

## 18. Suggested acceptance tests

Use test accounts and synthetic applicant data. Verify the actual status code, JSON response and persistent database state after each mutation.

| ID | Test | Expected result |
|---|---|---|
| T01 | TPO creates basic draft with name/title only | 201; job saved with DRAFT, empty JSON defaults |
| T02 | Publish with missing dates or expired closing date | 400; no invalid publication |
| T03 | Create with invalid CGPA, duplicate round IDs or unsupported custom field type | 400 |
| T04 | Student requests administrative endpoint | 403 |
| T05 | Student job list while one job is draft | Draft omitted; non-draft jobs returned |
| T06 | Student is below configured CGPA | Apply GET and POST both return 403; no new application |
| T07 | Placed student has ₹8 LPA, rule is 2×, offered ₹15 LPA | 403 under the package rule |
| T08 | Eligible student applies with attempted CGPA/name override | 201; stored answers use authoritative existing biodata |
| T09 | Student fills missing optional biodata or custom question | Value is saved only to application JSONB |
| T10 | Missing required custom field / invalid dropdown option | 400; no application created |
| T11 | Same student submits same job twice | First 201; second 400; one application row |
| T12 | Job closed or deadline reached | Submission rejected; job still visible in student listing |
| T13 | TPO retrieves applicant grid with dynamic fields | Columns match configuration; rows contain stored answers, null for missing values |
| T14 | Filter round and SHORTLISTED | Only matching current-round shortlisted applicants returned |
| T15 | PATCH edit preserves omitted fields | 200; omitted fields unchanged |
| T16 | Edit original published application fields | 400; original definitions preserved |
| T17 | Remove a used recruitment round | 400; timeline unchanged |
| T18 | Reopen job with extended future deadline | 200; status PUBLISHED; existing applications preserved |
| T19 | Delete draft / delete published job | Draft without applicants: 200; published: 400 |
| T20 | Shortlist first round with reject_remaining false | Listed candidates advance; others unchanged |
| T21 | Advance next round with reject_remaining true | Listed candidates advance; only unlisted source-stage candidates rejected |
| T22 | Include withdrawn or wrong-round student in bulk update | 400; no candidates in that request changed |
| T23 | Attempt to skip rounds | 400; history and status unchanged |
| T24 | Explicit reject with reject_remaining true | 400 |
| T25 | Final selection after last round | SELECTED; no confirmed placement row created by this API |
| T26 | Job without rounds, select directly from APPLIED | 200; SELECTED, current round null |
| T27 | Retry already processed shortlist | 400 if candidates no longer belong to source stage; no duplicate history event |
| T28 | Missing or expired token | 401 under configured JWT authentication |
| T29 | Failed batch containing valid and invalid IDs | Entire batch unchanged, confirming transaction behavior |
| T30 | Concurrent submissions for same job/student | One application only; verify clean error behavior |

## 19. Final implementation status

The current code establishes the complete initial path from creating a job to student applications, administrative applicant export and round-wise final selection. Nine operations have been written. Confirmed placements, student application tracking, additional information submissions and edit/withdrawal workflows remain future implementation tasks. The next integration work should verify actual model fields and JWT claims, exercise the test matrix, and provide the missing TPO full-detail retrieval if needed for editing and round configuration.
