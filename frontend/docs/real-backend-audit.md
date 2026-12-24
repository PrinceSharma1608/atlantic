# Frontend integration audit

The original 96 findings below describe the starting point. The evidence column records the check performed after implementation.

Chrome used the production Next.js build with local Django and isolated PostgreSQL data. Test files used local storage. Production infrastructure, email delivery and cloud storage were outside the run.

Browser indicates a rendered workflow or screen. API indicates a direct request through the frontend proxy or a Django integration test. Review indicates code inspection only. Each row covers the specific example described. Other combinations may still need testing.

Login checks also covered 5, 6, 8 and 12 completed profile items. The dashboard starts at 6 of 12. Progress is independent of job verification requirements.

| ID | Original finding | Method | Evidence |
|---:|---|---|---|
| 1 | Both profile correction shortcuts send semester 1 SGPA, even for “Student profile”. Pass the chosen field and semester or open the dedicated corrections screen. | Browser | Submitted name and semester 12 in one request. |
| 2 | TPO resolution displays requested changes as JSON but sends the editor values only. A name or email correction can be marked resolved with the original value intact. Show a proposed versus applied comparison. | Browser | Resolved the requested changes and checked the saved record. |
| 3 | The profile editor automatically picks the first pending request when none was selected. Separate saving a profile from resolving a specific request. | Browser | No pending request selected on direct profile entry. |
| 4 | Missing active and total backlog counts default to zero and get submitted on save. Preserve unknowns and submit changed fields only. | Browser | Blank backlog counts remained unknown after resolution. |
| 5 | Every resolution sends cgpa_verified, even for unrelated edits. Preserve the difference between untouched, explicitly verified and explicitly revoked. | Browser | Unrelated edits left CGPA verification unchanged. |
| 6 | “All” announcements send {scope:"ALL"}. The API requires {all:true}. | Browser | University-wide delivery reached student notifications. |
| 7 | Job announcements send {job_id:…}, which the audience validator rejects. Remove this choice or explicitly resolve intended recipients into reg_nos first. | Review | Only the five accepted audience choices are offered. |
| 8 | The placed filter sends a boolean named placed. Send placement_status with PLACED or UNPLACED. | Browser | Submitted placement_status with a student report. |
| 9 | Minimum and maximum CGPA report filters are rejected. The backend accepts min_ctc and max_ctc, which are different measures. | Review | Pay range uses CTC fields. |
| 10 | Semester GET returns an array. The view reads data.settings, so saved settings are invisible. Normalize the response or render the array. | Browser | Loaded semester settings. Array handling reviewed. |
| 11 | Job creation writes employment_type. Placement validation and reporting read job_details.job_type. This can skip internship or full-time rules and leave job-type reports incomplete. | Browser | Published a full-time job with job_type. |
| 12 | Add the per-job verified-only versus pending-verification choice on create and edit. Preserve all existing criteria when replacing the eligibility object. | Browser | Allowed pending verification and submitted an application. Verified-only enforcement also has Django coverage. |
| 13 | Expose require_verified_profile separately for later stages when applications are allowed before verification. | Browser | Observed the profile verification blocker. |
| 14 | Expose require_verified_cgpa. Explain its default when min_cgpa is present. | Browser | Observed the CGPA blocker and checked default guidance. |
| 15 | Expose require_verified_documents and explain that required evidence must still be attached. | Browser | Observed proof and qualification blockers. |
| 16 | Expose require_resume. | Browser | Submitted the resume requirement with a resume on file. |
| 17 | Add eligible_degrees selection. | Browser | Submitted eligible degree IDs. |
| 18 | Add eligible_programs selection with degree filtering. | Browser | Selected a program under the chosen degree. |
| 19 | Add min_diploma_percentage. | Browser | Submitted diploma threshold. |
| 20 | Add max_total_backlogs alongside the existing active-backlog limit. | Browser | Reproduced rejection with unknown backlogs and applied after saving them. |
| 21 | Add max_education_gap_years. | Browser | Submitted education gap limit. |
| 22 | The API also accepts allow_placed_students. The existing UNPLACED_ONLY and ALLOW_ALL rules cover common cases. Preserve the flag when editing existing jobs. | Review | Converted legacy allow_placed_students to a mutually exclusive placement rule. |
| 23 | Graduation batches use comma-separated text. Invalid values are silently dropped and parseInt accepts partial numbers. Use the graduation-year catalog and report invalid entries before submission. | Browser | Selected graduation batch 2028 from options. |
| 24 | Create and publish/reopen forms default to fixed dates in December 2026 and December 2027. Load saved dates for existing jobs and require intentional dates for new ones. | Browser | Submitted chosen opening and closing times. |
| 25 | Detail-page publish/reopen sends only status. If dates are missing or expired, offer the date editor on that screen too. | Review | Publish and reopen use an editable schedule. |
| 26 | Add editing for company, job title, description, CTC and job details. Current management focuses on status, dates and student editing. | Browser | Renamed the posting and checked the student-facing job. |
| 27 | Allow changes to the application form while still a draft. Keep post-publication changes in the additional-information flow. | Review | Form editing is limited to drafts. |
| 28 | Allow corrections to round names, timing and instructions. Respect the server restrictions on changing round order. | Review | Editor maps existing timeline entries and preserves IDs. |
| 29 | Round creation uses date only. Support the backend’s time and offset as well. | Browser | Entered a timed round and checked local display. |
| 30 | Add round descriptions to creation and display them on student job details. | Browser | Student saw round instructions. |
| 31 | Expose edit_allowed and edit_closes_at at creation. They are currently configured later. | Review | Creation submits editing permission and deadline. |
| 32 | Convert stored edit deadlines to local time before populating datetime-local. Slicing an offset timestamp and saving it as local can shift deadlines. | Review | Editor converts existing deadlines for local input. |
| 33 | Extend the ten hardcoded biodata choices with WhatsApp, date of birth, gender, program ID, degree ID, degree name, mode, admission year, total backlogs, lateral entry, gap years and profile verification. | Review | Form options provide supported biodata fields. |
| 34 | Use form options for field types, placement rules and previously used IDs. Prevent duplicate IDs before submission. | Review | Creation uses returned question types and placement rules. |
| 35 | Student criteria currently show minimum CGPA, active backlogs, batches and placement rule. Also show degree, program, school and diploma cutoffs, gap, lateral entry, total backlogs, verification, evidence and resume requirements. | Browser | Opened criteria before applying. |
| 36 | Use the job-options actions and source stages to populate valid decisions instead of a fixed status list and typed round IDs. | API | Progressed through two rounds to selection. UI uses action options. |
| 37 | Show the eligible registration numbers for each action. Distinguish candidates who can still be rejected or decline an offer. | Review | Eligible list and select-eligible use returned registrations. |
| 38 | Show each candidate’s blocked_reasons before submission, including pending required updates and unmet verification criteria. | API | Candidate reasons included pending verification and unanswered mandatory fields. |
| 39 | Add OFFER_DECLINED to the applicant filter. | Review | Declined offers are filterable. |
| 40 | Completion only checks SELECTED on the currently filtered rows. Backend also blocks APPLIED and SHORTLISTED across the whole job. The list-page Complete action has no equivalent check. | API | Django lifecycle tests cover unresolved applications. UI checks unfiltered candidates. |
| 41 | Clear or visibly summarize selected registrations when filters change. The active set combines checked rows and spreadsheet registrations, including ones no longer visible. | Review | Queue lists selected IDs and clears manual and uploaded selections after success. |
| 42 | Additional-information requests support multiple fields per request. The UI sends one. | API | Created two additional questions in one update. |
| 43 | Allow optional questions. The UI always sends required=true. | API | Submitted the mandatory answer alone successfully. |
| 44 | Offer biodata fields and the remaining custom types for updates, including email, phone, date, select, radio, multiselect, checkbox and boolean. | Review | Additional fields use form options. |
| 45 | Check generated update IDs against previously used IDs. Reusing a label can produce a duplicate. | Review | Custom update IDs use UUIDs. Duplicate rejection remains server-side. |
| 46 | Excel preview reduces the response to counts. Show per-row planned changes and status counts before confirmation. | API | Sent an Excel file and checked preview. UI renders row details. |
| 47 | Expose reject_remaining on the server workbook flow and send the same option in preview and confirm. The separate manual bulk action already has its own checkbox. | API | Confirmed the same workbook with reject_remaining. |
| 48 | Display the actual rejected_remaining registrations for review, not just the count. | API | Preview and confirmation identified the same omitted student. |
| 49 | Manual placement confirmation applies one CTC and stipend to all selected candidates. Allow different values per row as supported by the API. | Review | Manual offers map compensation per registration. |
| 50 | Expose placement_details, including location and explicit unpaid internship status, in manual confirmation. | API | Confirmed a paid placement with location and notes. Reviewed unpaid compensation handling. |
| 51 | The TPO placement list shows CTC and date. Include stipend and placement details so internships can be reviewed. | Review | Results include stipend. |
| 52 | The dedicated corrections page supports SGPA, both backlog counts, name, phone and personal email. Add WhatsApp, birth date and gender. | Browser | Submitted a personal name correction. |
| 53 | Add corrections for program, admission year, graduation year, CGPA, lateral entry and education gap. | Review | Academic editor includes dates, program, gap and backlog fields. |
| 54 | Add qualification corrections for title, institution, board/university, admission and passing years, percentage, CGPA and scale. | Review | Qualification fields map to the correction schema. |
| 55 | Allow related corrections in one request, including multiple semester results. | Browser | Submitted related personal and semester edits together. |
| 56 | Student correction semester choices stop at eight. Use the program limit and existing records. | Browser | Submitted semester 12. |
| 57 | Both correction lists lack limit/offset navigation. Requests beyond the default 50 can be missed. | Review | Student and staff lists use limit and offset. |
| 58 | Use request_id for direct lookup. The profile currently searches only the first page of the student’s requests. | Browser | Opened a specific request by ID. |
| 59 | TPO editing lacks personal fields, program, years, official CGPA, lateral entry and gap corrections. | Browser | Staff applied requested changes. Other fields checked in the editor. |
| 60 | Allow multiple semester corrections in one TPO save. | Review | Staff payload supports multiple semester rows. |
| 61 | Allow TPOs to correct qualification values and revoke verification. Current controls only mark unverified records verified. | Review | Staff can explicitly set or revoke qualification verification. |
| 62 | Display available academic details and qualification scores before verification. The staff profile response itself omits document links, so evidence viewing also needs backend support. | API | Staff profile includes qualification scores and linked evidence. Django tests check document access. |
| 63 | Replace hardcoded batch 2024, program 1, semester 6, 22 credits and eight-semester limit with selected program settings. | Review | Removed fixed semester input assumptions. Settings use option data. |
| 64 | Use program options for degree, study mode, search and active/inactive filtering where relevant. | Review | Degree, mode, search and inactive listing use program options. |
| 65 | Use semester options to display valid batches, configured semesters, open state, credits and current maximum. | Review | Configurations, batch choices and limits come from semester options. |
| 66 | Profile can render semesters from the API but the save loop uses a fixed degree count. Higher semesters can be skipped. | Browser | Student profile showed a saved higher semester. |
| 67 | Onboarding also caps server-enabled semesters by the local degree map. Use the returned semester numbers directly. | Browser | Onboarding saved semester 12 with academic history. |
| 68 | Distinguish calculated, official and effective CGPA on profile screens. | Review | Official, effective and calculated grades have distinct labels. |
| 69 | Allow multiple supporting file IDs per qualification. The profile editor sends one uploaded file. | Review | Qualification uploads collect multiple file IDs. |
| 70 | Offer multi-file resume upload. The dedicated endpoint already validates multiple files. | API | Uploaded two PDFs in one multipart request and checked both file IDs. |
| 71 | Expose existing file listing, detail and permitted deletion for managing uploads. Current generic file hooks are largely unused outside upload. | Browser | Profile listed uploaded files. Reviewed open and delete controls. |
| 72 | Onboarding uses separate upload and resume attachment requests. Reuse the dedicated resume upload flow to reduce orphaned uploads if attachment fails. | Review | Onboarding uses the dedicated resume upload route. |
| 73 | Add company reports with report_type=company. Show the supported grouping and placement statuses for this mode. | Browser | Requested a company report. |
| 74 | Add report column selection. The hook supports columns but the screen does not send them. | Review | Column selection maps to report options. |
| 75 | Add multiple admission batches and separate graduation-year selection. | Review | Admission and graduation years use distinct arrays. |
| 76 | Add degree and program filters. | Review | Degree and program filters use IDs. |
| 77 | Add company, job and job-type filters. | Review | Company, job and job type have separate filters. |
| 78 | Add minimum and maximum CTC filters. | Review | CTC bounds map to min_ctc and max_ctc. |
| 79 | Add grouping by graduation year, degree ID, program ID, specialization, company and job type alongside degree, program and batch. | Browser | Requested grouped results. |
| 80 | Render grouped_statistics. Selecting a grouping currently leaves the grouped breakdown invisible. | Review | Results render grouped statistics. |
| 81 | Preserve and display overall_summary and filtered_summary. The hook drops both. | Review | Overall and filtered summaries are separate. |
| 82 | Use report options to keep groupings, columns and placement statuses aligned. | Review | Report options provide accepted choices. |
| 83 | Add announcements for selected students via reg_nos with name/registration lookup. | Browser | Selected-student announcement reached the test user. |
| 84 | Add degree-targeted announcements. | Browser | Degree announcement reached the test user. |
| 85 | Add program-targeted announcements. | Browser | Program announcement reached the test user. |
| 86 | Use a validated admission batch picker. Blank batch values can send an empty audience. | Browser | Batch announcement reached the test user. |
| 87 | The real student announcements page is a placeholder. Announcements already arrive in the notifications feed. Use that feed with pagination or link directly to notifications. | Browser | Student announcements opened with delivered notices. |
| 88 | The real TPO students page is a placeholder. Connect active-student search, pagination and profile links. The options endpoint does not supply a full flagged-student directory. | Browser | Searched the directory and opened a student profile. |
| 89 | Student home omits the backend pending-action list, pending updates and editable-application list. Add direct links to the affected applications. | Browser | Confirmed pending update and recent activity render after submission. Reviewed editable links. |
| 90 | Show upcoming rounds separately from deadlines on student home. | Review | Upcoming rounds are separate from deadlines. |
| 91 | Use the returned verification breakdown, academic performance and eligible/ineligible job statistics on student home. | Review | Checked grade and verification displays plus job eligibility counts. |
| 92 | TPO dashboard omits active-account, unverified, unplaced, applicant and period-specific placement counts. | Browser | Loaded staff dashboard. Reviewed account and placement counts. |
| 93 | Show application status counts, verification percentage and recent recruitment activity on the TPO dashboard. | Review | Staff view renders status breakdown and recent activity. |
| 94 | Distinguish per-offer package statistics from the existing package summary. Show maximum offers per student and the offer distribution. | Review | Staff dashboard distinguishes offer statistics. |
| 95 | Preserve dynamic answer keys in responses. The mapper changes custom_field_1 to customField1 while the form still looks up the original field ID. Prepared field values may mask the mismatch. | Browser | Application detail preserved portfolioURL. |
| 96 | Preserve dynamic answer keys in requests. A valid ID like portfolioURL becomes portfolio_u_r_l and may fail validation. Test initial submission, edits and follow-up answers. | Browser | Submitted portfolioURL and inspected the saved response. |
