# Placement API changes

These changes use the existing placement tables. Apply the previously supplied [staff onboarding](../database/staff_onboarding.sql) and [semester settings](../database/semester_settings.sql) scripts before deploying the combined backend if they have not been applied.

## Selection and placement

- `SELECTED` means confirmation is pending. TPO must resolve all applied, shortlisted and selected applications before marking a job `COMPLETED`. Completed jobs are read-only. Company, title, job details and advertised compensation are frozen at the first confirmed placement.
- Students can withdraw from `APPLIED` and `SHORTLISTED`. For a selected offer, send `PATCH /api/placement/applications/{job_id}/` with `{"action":"DECLINE_OFFER"}`. This records `OFFER_DECLINED` in the history with the student's ID. Check `can_decline_offer` and `can_withdraw` on the application before offering either action.
- TPO confirms with `POST /api/tpo/jobs/{job_id}/placements/`. Only this step creates a placement. A full-time job requires positive CTC. An internship requires positive stipend unless explicitly unpaid. For an unpaid internship send `{"placements":[{"reg_no":"2412345678","ctc":null,"placement_details":{"unpaid":true}}]}`. Omitted CTC defaults to the job's CTC. Other job types require positive CTC or stipend.
- Student applications expose `advertised_ctc` from the posting and `confirmed_ctc` from the placement. The existing `ctc` field shows the confirmed value once placed. Student placement records and dashboard offers also expose both amounts.
- Completed jobs no longer generate actionable requests for additional information.

Shortlisting, selection and confirmation recheck eligibility and mandatory additional information. A blocked candidate rejects the whole operation. Selected students can respond to new information requests but cannot edit their original answers.

## Verification and eligibility

Job `eligibility_criteria` accepts four optional booleans.

| Field | Behavior |
| --- | --- |
| `require_verified_profile` | Require the academic profile verification flag. |
| `require_verified_cgpa` | Require verified CGPA. Defaults to true when `min_cgpa` is present. |
| `require_verified_documents` | True requires at least one qualification and verified, documented records for every submitted qualification. When omitted, percentage thresholds use verified qualifications only. Explicit false allows provisional percentages. |
| `require_resume` | Require an attached resume. |

TPO can review qualifications with `PATCH /api/tpo/students/{reg_no}/profile/`.

```json
{
  "cgpa_verified": true,
  "changes": {
    "qualifications": [{"qualification_id": 42, "verified": true}]
  }
}
```

Verification requires an attached document belonging to that student. Editing qualification metadata clears its verification unless TPO explicitly verifies it in the same request.

## Reporting

- Both the TPO dashboard and reports count active accounts. `batch` and `batch_year` refer to admission year. Use `graduation_year` for the graduating class. Report filters also accept `batches` and `graduation_years` arrays.
- Offer filters narrow the offers returned. A placed student without a matching offer is omitted from the detail rows. Cohort placement counts retain the actual status. Use `students_with_matching_offers` for the filtered count.
- The headline package statistics use the highest positive CTC per student. `offer_packages` includes every positive CTC. Stipend-only and unpaid placements still count as placements.

- `overall_summary` describes the active student cohort before offer and status filters. `filtered_summary` counts unique students and offers in the returned rows, before column projection. The compatibility field `summary` retains cohort-level placement counts with offer filters alone and follows an explicit PLACED or UNPLACED status filter.
