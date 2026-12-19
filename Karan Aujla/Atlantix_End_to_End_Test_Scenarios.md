# Atlantix End-to-End Test Scenarios

**Scope:** Sequential end-to-end QA test scenarios covering all 13 business workflows across `accounts`, `biodata`, `placements`, `tpo`, `dash`, and `utils/profile_corrections.py`.  
**Prerequisites:** Use isolated PostgreSQL, synthetic student accounts, an active TPO account, and an enabled 2024 admission batch. Seed the degree and program catalog. Directory prefill is optional. Complete onboarding and obtain a TPO token before testing staff actions.
**Important Note on Execution Status:** All expected outcomes below are derived from code inspection (`accounts/`, `biodata/`, `placements/`, `tpo/`, `dash/`, `utils/`). Do not run destructive flows against `NEON_DATABASE_URL` (`DB_ENV=production`).

---

## Recommended Testing Order (Dependency Graph)

```text
E2E-01 (Signup & First Login) ──▶ E2E-02 (Login, OTP Reset & Logout)
         │
         ▼
E2E-03 (Biodata & Locks) ──▶ E2E-04 (SGPA, CGPA & Verification Reset)
         │                            │
         ├──▶ E2E-05 (Resumes & Qualifications via file_ids)
         │
         ▼
E2E-06 (TPO Job Create & Publish) ──▶ E2E-07 (Eligibility & Dynamic Apply)
         │                                     │
         ├──▶ E2E-08 (Edit Window & Withdraw) ◀┘
         ├──▶ E2E-09 (Dynamic Rounds & Bulk Shortlist/Reject/Select)
         ├──▶ E2E-10 (Additional Info JobUpdates & ApplicationUpdates)
         ├──▶ E2E-11 (Placement Confirm, Offer Declined & Dream Packages)
         ├──▶ E2E-12 (Profile Correction Requests & TPO Verification)
         └──▶ E2E-13 (Student/TPO Dashboards, Reports & Notifications)
```

---

## E2E-01 — Student Registration & First-Time Password Change

**Objective:** Verify student signup, master-directory preloading, temporary password gating, and mandatory first-login password change.  
**IDs / Tokens to Retain:** `password_change_token` (Step 2) -> `student_token` (Step 4).

| Step | API Call | Input / Action | Expected Status & Outcome | Retained Data / State Change |
| :---: | :--- | :--- | :--- | :--- |
| 1 | `POST /api/accounts/signup/` | `{"email": "sample.2427030001@muj.manipal.edu"}` | `200` `{"message": "Password sent successfully"}` (assuming mail submission succeeds). | `students` row created (`last_login=NULL`, hashed 16-char password); `student_academics` row created (`program_id` prefilled on a unique match, year from registration number). |
| 2 | `POST /api/accounts/login/` | `{"email": "sample.2427030001@muj.manipal.edu", "password": "<temp_pw>"}` | `200` with `first_login: true`, `password_change_required: true`, `password_change_token`, `expires_in: 600`. **No `token` key.** | Retain `password_change_token`. `last_login` remains `NULL`. |
| 3 | `GET /api/biodata/personal/` | Send `Authorization: Bearer <password_change_token>` | `401 Unauthorized`. | Confirms challenge token cannot access protected APIs. |
| 4 | `POST /api/accounts/change-password/` | `{"password_change_token": "...", "new_password": "ExamplePass!2027"}` (no `Authorization` header) | `200` with `token`, `first_login: false`, `password_change_required: false`, `role: "student"`. | Store `student_token = token`. `last_login` populated; password hash updated. |
| 5 | `POST /api/accounts/change-password/` | Replay Step 4 with same `password_change_token` | `401` (`"Password-change token no longer valid"`). | Single-use challenge enforced (`last_login` non-null + `password_stamp` changed). |
| 6 | `GET /api/biodata/personal/` | `Authorization: Bearer <student_token>` | `200` returning `reg_no: "2427030001"`, `email`, `name`, null personal fields. | Student authenticated end-to-end. |

---

## E2E-02 — Normal Login, Password Reset (OTP) & Logout Revocation

**Objective:** Verify voluntary password change token rotation, forgot-password OTP lifecycle, and immediate JWT revocation on logout.  
**IDs / Tokens to Retain:** `student_token_1` -> `student_token_2` -> `otp_code` -> `student_token_3`.

| Step | API Call | Input / Action | Expected Status & Outcome | Retained Data / State Change |
| :---: | :--- | :--- | :--- | :--- |
| 1 | `POST /api/accounts/login/` | Valid student email + `ExamplePass!2027` | `200` returning `token` (`student_token_1`), `role: "student"`. | `students.last_login` updated. |
| 2 | `POST /api/accounts/change-password/` | Bearer `student_token_1`, body `{"current_password": "ExamplePass!2027", "new_password": "ExamplePass2!2027"}` | `200` returning new `token` (`student_token_2`). | `password_stamp` changes in DB. |
| 3 | `GET /api/biodata/personal/` | Bearer `student_token_1` (old token) | `401` (`"Session expired. Log in again."`). | Old JWT invalidated immediately on password change. |
| 4 | `POST /api/accounts/resetpw/` | `{"email": "sample.2427030001@muj.manipal.edu"}` | `200` generic message. | `email_otps` stores 64-char HMAC digest (`attempts=0`). |
| 5 | `POST /api/accounts/validateotp/` | `{"email": "...", "otp": "0000000"}` (wrong OTP) | `400` (`"Invalid or expired OTP"`). | `email_otps.attempts` increments to `1`. |
| 6 | `POST /api/accounts/validateotp/` | `{"email": "...", "otp": "<real_7_digit_otp>"}` | `200` (`"OTP validated successfully"`). | Preview does **not** delete OTP row. |
| 7 | `POST /api/accounts/newpw/` | `{"email": "...", "otp": "<real_7_digit_otp>", "new_password": "ExamplePass3!2027"}` | `200` (`"Password changed successfully"`). | Password updated; `email_otps` row deleted; `student_token_2` invalidated. |
| 8 | `POST /api/accounts/newpw/` | Replay Step 7 with same OTP | `400` (`"Invalid or expired OTP"`). | Single-use OTP confirmed. |
| 9 | `POST /api/accounts/login/` | Login with `ExamplePass3!2027` | `200` returning `student_token_3`. | Fresh session established. |
| 10 | `POST /api/accounts/logout/` | Bearer `student_token_3`, empty body | `200` (`"Logged out successfully"`). | `jti` inserted into `revoked_access_tokens`. |
| 11 | `GET /api/dash/student/` | Reuse `student_token_3` after logout | `401` (`"Token is no longer valid"`). | `AtlantixJWTAuthentication` blocks revoked JWT across all apps. |

---

## E2E-03 — Biodata Completion & Fill-Once Field Locking

**Objective:** Verify that students can update their mobile, WhatsApp and personal email while saved academic and identity fields remain locked.
**Prerequisites:** Fresh `student_token` from login.

| Step | API Call | Input / Action | Expected Status & Outcome | Retained Data / State Change |
| :---: | :--- | :--- | :--- | :--- |
| 1 | `GET /api/biodata/personal/` | Bearer `student_token` | `200` showing which fields are `null`. | Identify `null` fields. |
| 2 | `POST /api/biodata/personal/` | `{"personal_email": "alt@example.com", "phone_no": "9876543210", "gender": "Male"}` | `200` `updated_fields: ["personal_email", "phone_no", "gender"]`. | `student_personal` row created/updated. |
| 3 | `POST /api/biodata/personal/` | Attempt to overwrite `phone_no` (`"9111111111"`) and fill `date_of_birth` (`"2005-05-10"`), plus unknown key `{"reg_no": "9999999999"}` | `200` `updated_fields: ["phone_no", "date_of_birth"]`. | Phone changes to `9111111111` and date of birth is saved. Registration number remains unchanged. |
| 4 | `GET /api/biodata/degrees/` | Bearer `student_token` | `200` array of degrees. | Retain valid `degree_id`. |
| 5 | `GET /api/biodata/programs/?degree_id={{degree_id}}` | Query param `degree_id` | `200` array including `program_id`, `course_name`, `specialization`, `mode`. | Retain valid `program_id`. |
| 6 | `POST /api/biodata/academic/` | `{"lateral_entry": false, "education_gap_years": 0, "graduation_year": 2028}` | `200` `updated_fields` contains newly set non-null fields (including `graduation_year` if previously null). | `lateral_entry=false` and `education_gap_years=0` are now non-null and **locked**. |
| 7 | `POST /api/biodata/academic/` | Attempt `{"lateral_entry": true, "education_gap_years": 2, "cgpa": 9.99, "profile_verified": 1}` | `200` `updated_fields: []`. | All locked/server-only fields remain unchanged. |

---

## E2E-04 — SGPA Addition, Weighted CGPA Calculation & Verification Reset

**Objective:** Verify weighted CGPA, semester locking and verification reset with configured credits.
**Prerequisites:** Assign a program and configure semesters 1, 2 and 3 for the student's cohort with 20, 20 and 25 credits respectively. Leave semester 6 closed.

| Step | API Call | Input / Action | Expected Status & Outcome | Retained Data / State Change |
| :---: | :--- | :--- | :--- | :--- |
| 1 | `POST /api/biodata/academic/` | `{"semester_results": [{"semester": 1, "sgpa": 9.00}, {"semester": 2, "sgpa": 8.50}]}` | `200` `inserted_semesters: [1, 2]`. | Semesters 1 & 2 inserted; `cgpa` updated to `(9.00*20 + 8.50*20)/40 = 8.75`. |
| 2 | `GET /api/biodata/academic/` | Bearer `student_token` | `200` `cgpa: "8.75"`, `profile_verified: 0`. | Confirm provisional CGPA. |
| 3 | `PATCH /api/tpo/students/{{student_reg_no}}/profile/` | Bearer `tpo_token`, `{"cgpa_verified": true}` | `200` `academic_result.profile_verified: 1`. | `profile_verified=1`, `verified_at` set. |
| 4 | `POST /api/biodata/academic/` | Student adds `{"semester_results": [{"semester": 1, "sgpa": 10.00}, {"semester": 3, "sgpa": 9.20}]}` | `200` `inserted_semesters: [3]` (Sem 1 ignored). | `cgpa` recalculated: `(9.00*20 + 8.50*20 + 9.20*25)/65 = 8.92`; **`profile_verified` reset to `0` and `verified_at=NULL`**. |
| 5 | `GET /api/biodata/academic/` | Bearer `student_token` | `200` `cgpa: "8.92"`, `profile_verified: 0`, `verified_at: null`. | Verification invalidation confirmed. |
| 6 | `POST /api/biodata/academic/` | `{"semester_results": [{"semester": 6, "sgpa": 9.00}]}` | `400` (`"Semester 6 is not open for this batch and program"`). | Transaction rolled back; no partial write. |

---

## E2E-05 — Resume & Qualification Document Management

**Objective:** Verify qualification uniqueness (`CLASS_10`/`CLASS_12`), document linking via `file_ids`, verification lock on deletion, and resume linking/unlinking.  
**Prerequisites:** Upload a document using `POST /api/files/` as the student and keep the returned `file_id`, or seed a file belonging to that student.

| Step | API Call | Input / Action | Expected Status & Outcome | Retained Data / State Change |
| :---: | :--- | :--- | :--- | :--- |
| 1 | `POST /api/biodata/qualifications/` | `{"qualification_type": "CLASS_12", "institution_name": "Sample School", "passing_year": 2024, "percentage": 93.5, "file_ids": [{{file_id}}]}` | `200` returning `qualification_id`. | Retain `qualification_id`. `student_qualifications` + `qualification_documents` inserted. |
| 2 | `POST /api/biodata/qualifications/` | Repeat `qualification_type: "CLASS_12"` without `qualification_id` | `400` (`{"qualification_type": "Qualification already exists"}`). | Duplicate `CLASS_12` prevented. |
| 3 | `POST /api/biodata/qualifications/` | Send foreign `file_ids` owned by another student | `400` (`{"file_ids": "Invalid or unauthorized file"}`). | File ownership enforced. |
| 4 | `GET /api/biodata/qualifications/` | Bearer `student_token` | `200` array including qualification + `documents` metadata. | Verify metadata returned without object keys/URLs. |
| 5 | `POST /api/biodata/resumes/` | `{"file_ids": [{{file_id}}]}` | `200` `attached_files: [{{file_id}}]`. | `student_resumes` link created. |
| 6 | `GET /api/biodata/resumes/` | Bearer `student_token` | `200` array with `file_id`, `file_name`, `file_type`, `file_size`, `uploaded_at`. | Verify resume listed. |
| 7 | `DELETE /api/biodata/resumes/?file_id={{file_id}}` | Query param `file_id` | `200` `{"message": "Resume deleted", "file_id": ...}`. | Mapping deleted (`Files` row preserved). |
| 8 | `DELETE /api/biodata/qualifications/?qualification_id={{qualification_id}}` | When `verified == 0` | `200` (`"Qualification deleted"`). | Qualification + `QualificationDocuments` deleted. (If `verified == 1`, returns `403`). |

---

## E2E-06 — TPO Job Creation, Draft Lifecycle & Publication

**Objective:** Verify TPO authorization, draft edit/delete rules, dynamic job configuration validation, and publishing notification creation.
**IDs / Tokens to Retain:** `tpo_token`, `job_id`, `draft_job_id`, `round_id_1`, `round_id_2`.

| Step | API Call | Input / Action | Expected Status & Outcome | Retained Data / State Change |
| :---: | :--- | :--- | :--- | :--- |
| 1 | `POST /api/accounts/login/` | Valid TPO credentials (`@jaipur.manipal.edu`) | `200` returning `token` (`tpo_token`), `role: "tpo"`. | Retain `tpo_token`. |
| 2 | `POST /api/tpo/jobs/create/` | Draft job with `company_name`, `job_title`, `ctc: 1200000`, `eligibility_criteria: {"min_cgpa": 7.5}`, `application_fields` (`student_name` biodata + `portfolio` custom url + `preferred_location` select), `recruitment_timeline` (`round_id: 10`, `round_id: 20`), `status: "DRAFT"` | `201` returning `job_id`. | Retain `job_id`, `round_id_1=10`, `round_id_2=20`. Hidden from `GET /api/placement/jobs/`. |
| 3 | `PATCH /api/tpo/jobs/{{job_id}}/manage/` | `{"job_title": "Software Engineer"}` | `200` `status: "DRAFT"`. | Draft updated; no notification row created. |
| 4 | `PATCH /api/tpo/jobs/{{job_id}}/manage/` | `{"status": "PUBLISHED", "opens_at": "<past_or_now_iso>", "closes_at": "<future_iso>"}` | `200` `status: "PUBLISHED"`. | Job now visible to students; `NOTIFICATION` row (`{"all": true}`) created. |
| 5 | `PATCH /api/tpo/jobs/{{job_id}}/manage/` | Attempt to alter `application_fields` on published job | `400` (`"Use additional information requests to modify published application forms"`). | Form immutability enforced after publish. |
| 6 | `DELETE /api/tpo/jobs/{{job_id}}/manage/` | Attempt to delete published job | `400` (`"Only draft jobs can be deleted"`). | Published job protected. |
| 7 | `POST /api/tpo/jobs/create/` + `DELETE` | Create a separate `DRAFT` (`draft_job_id`) -> `DELETE /api/tpo/jobs/{{draft_job_id}}/manage/` | `201` then `200` (`"Draft job deleted successfully"`). | Clean draft deletion verified. |

---

## E2E-07 — Student Eligibility Checking & Dynamic Application Submission

**Objective:** Verify eligibility enforcement on both `GET` and `POST`, biodata override protection, and atomic `APPLIED` creation.  
**Prerequisites:** Publish the E2E-06 job. Reverify the first student's 8.92 CGPA after the semester 3 update and verify the second student's 6.50 CGPA. Leave the application verification exception off.

| Step | API Call | Input / Action | Expected Status & Outcome | Retained Data / State Change |
| :---: | :--- | :--- | :--- | :--- |
| 1 | `GET /api/placement/jobs/` | Bearer `student_token` | `200` listing `job_id` with `is_application_open: true`. | Visible to both eligible and ineligible students. |
| 2 | `GET /api/placement/jobs/{{job_id}}/apply/` | Bearer `student2_token` (CGPA 6.50 < 7.5) | `403` `{"message": "You are not eligible for this job", "reasons": ["Minimum CGPA required: 7.5. Your CGPA: 6.50"]}`. | Eligibility enforced on GET. |
| 3 | `POST /api/placement/jobs/{{job_id}}/apply/` | Bearer `student2_token` bypassing GET | `403` with same `reasons`. | Eligibility enforced on POST. |
| 4 | `GET /api/placement/jobs/{{job_id}}/apply/` | Bearer `student_token` (eligible) | `200` returning `can_apply: true` and `application_fields` (`student_name` `readonly: true`, `preferred_location` `readonly: false`). | Dynamic schema ready. |
| 5 | `POST /api/placement/jobs/{{job_id}}/apply/` | Forged `{"answers": {"student_name": "Fake Name", "preferred_location": "Jaipur", "portfolio": "https://example.com"}}` | `201` returning `application_id`, `status: "APPLIED"`. | Retain `application_id`. DB `answers["student_name"]` holds **actual DB name**, not `"Fake Name"`. `status_history` has 1 `APPLIED` event. |
| 6 | `GET /api/placement/jobs/{{job_id}}/apply/` | Repeat GET after applying | `200` `already_applied: true`, `can_apply: false`, all fields `readonly: true`. | Prevents duplicate UI submission. |
| 7 | `POST /api/placement/jobs/{{job_id}}/apply/` | Repeat POST | `400` (`"You have already applied for this job"`). | Duplicate application blocked. |

---

## E2E-08 — Job Edit Window & Application Withdrawal

**Objective:** Verify job-level editing gates (`edit_allowed` + `edit_closes_at`) and irreversible withdrawal.  
**Prerequisites:** Application from E2E-07 (`status="APPLIED"`).

| Step | API Call | Input / Action | Expected Status & Outcome | Retained Data / State Change |
| :---: | :--- | :--- | :--- | :--- |
| 1 | `PATCH /api/placement/applications/{{job_id}}/` | Bearer `student_token`, `{"action": "EDIT", "answers": {"preferred_location": "Bengaluru"}}` (while `edit_allowed=false`) | `403` (`"Application editing is not allowed"`). | Edit blocked when closed. |
| 2 | `PATCH /api/tpo/jobs/{{job_id}}/manage/` | Bearer `tpo_token`, `{"edit_allowed": true, "edit_closes_at": "<future_iso>"}` | `200` `edit_window_open: true`. | `NOTIFICATION` row created for eligible applicants. |
| 3 | `GET /api/dash/student/` & `GET /api/placement/applications/` | Bearer `student_token` | `200`: `can_edit: true` on application summary and entry appears in `dashboard.editable_applications`. | Confirms `can_edit_application` alignment. |
| 4 | `PATCH /api/placement/applications/{{job_id}}/` | Bearer `student_token`, `{"action": "EDIT", "answers": {"preferred_location": "Bengaluru"}}` | `200` updated `answers` (retaining `portfolio` & `student_name`). | Only permitted changed field updated. |
| 5 | `PATCH /api/placement/applications/{{job_id}}/` | Attempt to override biodata `{"action": "EDIT", "answers": {"student_name": "Hacked"}}` | `200` (silently retains DB `student_name`). | Authoritative biodata preserved. |
| 6 | `PATCH /api/placement/applications/{{job_id}}/` | On a second test student (`student3`): `{"action": "WITHDRAW"}` | `200` `status: "WITHDRAWN"`. | `withdrawn_at` set; `status_history` appended. |
| 7 | `POST /api/placement/jobs/{{job_id}}/apply/` | `student3` tries to re-apply after withdrawal | `400` (`"You have already applied for this job"`). | Reapplication after withdrawal blocked. |

---

## E2E-09 — Dynamic Recruitment Rounds & Bulk Shortlisting

**Objective:** Verify spreadsheet-ready applicant retrieval, ordered round progression, `reject_remaining`, and atomic rejection of invalid batches.  
**Prerequisites:** Two `APPLIED` students (`2427030001`, `2427030004`) on `job_id` with timeline `[round 10, round 20]`.

| Step | API Call | Input / Action | Expected Status & Outcome | Retained Data / State Change |
| :---: | :--- | :--- | :--- | :--- |
| 1 | `GET /api/tpo/jobs/{{job_id}}/applicants/` | Bearer `tpo_token` | `200` with `columns` (including `answer_*`) and `rows`. | Confirm both students in `APPLIED` (`current_round: null`). |
| 2 | `PATCH /api/tpo/jobs/{{job_id}}/applicants/` | Try skipping round 1: `{"reg_nos": ["2427030001"], "status": "SHORTLISTED", "round_id": 20}` | `400` with `invalid_reg_nos: ["2427030001"]`. | Cannot skip round 10. |
| 3 | `PATCH /api/tpo/jobs/{{job_id}}/applicants/` | `{"reg_nos": ["2427030001", "2427039999"], "status": "SHORTLISTED", "round_id": 10}` | `400` with `invalid_reg_nos: ["2427039999"]`. | **Atomic:** `2427030001` remains `APPLIED`. |
| 4 | `PATCH /api/tpo/jobs/{{job_id}}/applicants/` | `{"reg_nos": ["2427030001"], "status": "SHORTLISTED", "round_id": 10, "reject_remaining": true}` | `200` `updated_count: 1`, `rejected_remaining_count: 1`, `rejected_students: ["2427030004"]`. | `2427030001` -> `SHORTLISTED (round 10)`; `2427030004` -> `REJECTED (round null)`; notifications created. |
| 5 | `PATCH /api/tpo/jobs/{{job_id}}/applicants/` | `{"reg_nos": ["2427030001"], "status": "SHORTLISTED", "round_id": 20}` | `200` `round_id: 20`. | `2427030001` advances to round 20. |
| 6 | `PATCH /api/tpo/jobs/{{job_id}}/applicants/` | `{"reg_nos": ["2427030001"], "status": "SELECTED"}` | `200` `status: "SELECTED"`, `round_id: 20`. | Ready for placement confirmation or offer decline. |

---

## E2E-10 — Additional Information Requests (`JobUpdates` & `ApplicationUpdates`)

**Objective:** Verify post-publish dynamic field additions, pending update visibility, JSONB merge preservation, and duplicate submission prevention.  
**IDs to Retain:** `update_id`.

| Step | API Call | Input / Action | Expected Status & Outcome | Retained Data / State Change |
| :---: | :--- | :--- | :--- | :--- |
| 1 | `POST /api/tpo/jobs/{{job_id}}/updates/` | Bearer `tpo_token`, `{"fields": [{"id": "github", "label": "GitHub", "source": "custom", "type": "url", "required": true}]}` | `201` returning `update_id: 1`. | Retain `update_id`. `job.updates` appended; `NOTIFICATION` row created. |
| 2 | `POST /api/tpo/jobs/{{job_id}}/updates/` | Attempt duplicate field ID `{"fields": [{"id": "portfolio", ...}]}` | `400` (`"Duplicate field ID: portfolio"`). | Uniqueness across original + updates enforced. |
| 3 | `GET /api/placement/applications/{{job_id}}/updates/` | Bearer `student_token` | `200` `total_pending_updates: 1`, listing `update_id: 1`. | Pending update visible (even if `edit_allowed=false`). |
| 4 | `POST /api/placement/applications/{{job_id}}/updates/` | `{"update_id": 1, "answers": {"github": "https://github.com/sample"}}` | `200` `completed_updates: [1]`, `pending_updates_count: 0`. | Merged into `answers` without erasing `student_name`, `preferred_location`, `portfolio`. |
| 5 | `POST /api/placement/applications/{{job_id}}/updates/` | Replay Step 4 | `400` (`"Update already submitted"`). | Resubmission prevented. |
| 6 | `GET /api/tpo/jobs/{{job_id}}/applicants/` | Bearer `tpo_token` | `200` includes `answer_github` column populated for `2427030001`. | TPO spreadsheet reflects newly submitted field. |

---

## E2E-11 — Placement Confirmation, Offer Declined & Dream-Package Eligibility

**Objective:** Verify separation of `SELECTED` vs `PLACED`, confirmed CTC recording, `OFFER_DECLINED`, and dream package rules (`PACKAGE_MULTIPLIER` / `PACKAGE_INCREMENT` / `MINIMUM_PACKAGE` / `UNPLACED_ONLY`).

| Step | API Call | Input / Action | Expected Status & Outcome | Retained Data / State Change |
| :---: | :--- | :--- | :--- | :--- |
| 1 | `GET /api/placement/my-placements/` | While `2427030001` is `SELECTED` (before confirmation) | `200` `is_placed: false`, `total_placements: 0`. | `SELECTED` is not placed. |
| 2 | `POST /api/tpo/jobs/{{job_id}}/placements/` | Bearer `tpo_token`, `{"placements": [{"reg_no": "2427030001", "ctc": 1000000, "stipend": 40000, "placement_details": {"offer_type": "FTE"}}]}` | `201` `confirmed_count: 1`, `confirmed_students: ["2427030001"]`. | `student_placements` row created (`ctc: 1000000.00`); `job_applications.status` -> `PLACED`; notification created. |
| 3 | `GET /api/placement/my-placements/` | Bearer `student_token` | `200` `is_placed: true`, `highest_ctc: "1000000.00"`, 1 placement. | Confirmed placement authoritative. |
| 4 | `POST /api/tpo/jobs/create/` (Published `dream_job_id`) | `ctc: 1800000`, `eligibility_criteria: {"placement_rule": {"type": "PACKAGE_MULTIPLIER", "value": 2}}` | `201` returning `dream_job_id`. | Required CTC for placed student = `1000000 * 2 = 2000000` (20 LPA). |
| 5 | `GET /api/placement/jobs/{{dream_job_id}}/apply/` | Bearer `student_token` | `403` (`"Minimum eligible package: 20.00 LPA. Offered package: 18.00 LPA"`). | Dream-package multiplier enforced against confirmed CTC. |
| 6 | `PATCH /api/tpo/jobs/{{dream_job_id}}/manage/` | Update `ctc: 2200000` | `200`. | Now `2200000 >= 2000000`. |
| 7 | `GET /api/placement/jobs/{{dream_job_id}}/apply/` | Bearer `student_token` | `200` `is_eligible: true`, `can_apply: true`. | Placed student eligible for qualifying dream job. |
| 8 | `PATCH /api/tpo/jobs/{{job_id}}/applicants/` | On another `SELECTED` student: `{"reg_nos": ["2427030005"], "status": "OFFER_DECLINED"}` | `200` `updated_count: 1`. | `OFFER_DECLINED` recorded; no `student_placements` row created. |
| 9 | `PATCH /api/tpo/jobs/{{job_id}}/manage/` | Close -> `{"status": "CLOSED"}` -> Complete `{"status": "COMPLETED"}` | `200` `status: "COMPLETED"`, `edit_allowed: false`. | Job finalized. |

---

## E2E-12 — Profile Correction Requests & TPO Verification

**Objective:** Verify students cannot self-modify locked biodata via correction requests, and TPO atomic resolution/rejection/verification.  
**IDs to Retain:** `request_id`.

| Step | API Call | Input / Action | Expected Status & Outcome | Retained Data / State Change |
| :---: | :--- | :--- | :--- | :--- |
| 1 | `POST /api/biodata/correction-requests/` | Bearer `student_token`, `{"reason": "Official CGPA is 9.35", "changes": {"academic": {"cgpa": 9.35}}}` | `201` returning `request_id`, `status: "PENDING"`. | Retain `request_id`. `student_academics` is **unchanged**. |
| 2 | `GET /api/tpo/correction-requests/?status=PENDING` | Bearer `tpo_token` | `200` listing `request_id`. | TPO sees pending queue. |
| 3 | `GET /api/tpo/students/{{student_reg_no}}/profile/` | Bearer `tpo_token` | `200` showing `personal`, `academic`, `qualifications` (without Aadhaar/PAN). | TPO reviews current state. |
| 4 | `PATCH /api/tpo/students/{{student_reg_no}}/profile/` | Try `{"request_id": {{request_id}}, "status": "REJECTED", "changes": {"personal": {"gender": "Female"}}, "remark": "No"}` | `400` (`"Rejecting a request cannot modify the profile"`). | Rejection mutation blocked. |
| 5 | `PATCH /api/tpo/students/{{student_reg_no}}/profile/` | `{"request_id": {{request_id}}, "status": "RESOLVED", "changes": {"academic": {"cgpa": 9.35}}, "cgpa_verified": true, "remark": "Verified against transcript."}` | `200` `status: "RESOLVED"`, `academic_result.cgpa: "9.35"`, `academic_result.profile_verified: 1`. | Biodata updated + verified + request marked `RESOLVED` atomically. |
| 6 | `PATCH /api/tpo/students/{{student_reg_no}}/profile/` | Replay Step 5 on already-resolved `request_id` | `400` (`"This request has already been handled"`). | Single-resolution rule enforced. |

---

## E2E-13 — Dashboards, Reports & Notification Records

**Objective:** Verify Student/TPO dashboard aggregation, flexible report filtering/grouping/columns, and DB notification persistence.

| Step | API Call | Input / Action | Expected Status & Outcome | Retained Data / State Change |
| :---: | :--- | :--- | :--- | :--- |
| 1 | `GET /api/dash/student/` | Bearer `student_token` | `200` reflecting `placement_status: "PLACED"`, `highest_ctc: "1000000.00"`, `verification.profile_verified: 1`, `pending_updates_count: 0`, `announcements: []`. | All KPIs reflect prior E2E state. |
| 2 | `GET /api/dash/tpo/?graduation_year=2028` | Bearer `tpo_token` | `200` with `students`, `recruitment`, `applications`, `packages`, `department_wise`, `monthly_placements`, `package_distribution`, `multiple_offer_statistics`, `recent_recruitment_activity`. | Filter validation + IST aggregation verified. |
| 3 | `POST /api/tpo/reports/` | `{"filters": {"placement_status": "PLACED", "min_ctc": 500000}, "group_by": "program", "columns": ["reg_no", "name", "company_name", "ctc"]}` | `200` returning `summary`, `grouped_statistics`, `total_rows`, and projected `rows`. | Report matches confirmed `student_placements`. |
| 4 | `POST /api/tpo/announcements/` | `{"title": "Drive Briefing", "message": "Report to auditorium at 10 AM.", "recipients": {"all": true}}` | `201` `type: "ANNOUNCEMENT"`. | Row persisted in `notifications` table. |
