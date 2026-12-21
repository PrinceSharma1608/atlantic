# TPO Excel imports

Use an authenticated TPO account and a published or closed job. Each endpoint accepts GET to download a blank Excel template and POST to preview or confirm a multipart upload.

| Endpoint | Purpose |
| --- | --- |
| `/api/tpo/jobs/{job_id}/applicants/import/` | Update existing applications for this job |
| `/api/tpo/jobs/{job_id}/placements/import/` | Record placements for already selected applicants |

## Import a selection list

1. Download the applicants template. Put one 10-digit registration number per row in `reg_no`. Leave all statuses blank for final selection. A workbook containing only the `reg_no` column also works.
2. POST the workbook as multipart field `file` with `mode=preview`. Review `counts`, `rows` and `rejected_remaining`. Preview makes no changes.
3. Within 10 minutes, POST the identical file to the same endpoint with `mode=confirm` and the returned `preview_token`. Use the same TPO account and options. Saving the workbook again can change its bytes and require a fresh preview.
4. Check the returned counts. If validation fails, correct the reported rows and preview again. Confirmation rechecks eligibility and application state. A failure rolls back the entire import, including database notifications.

For explicit results fill in every status. Use the job's actual round IDs.

| status | round_id | Required starting stage |
| --- | --- | --- |
| SHORTLISTED | Destination round ID | Applied for the first round or shortlisted in the preceding round |
| SELECTED | Blank or final round ID | Shortlisted in the final round or applied for a job without rounds |
| REJECTED | Blank to infer the current round | Applied or shortlisted |

**Omitted applicants stay unchanged by default.** To reject everyone else at the same starting stage, include `reject_remaining=true` in both requests. This requires a single shortlist or selection stage. Review every registration number in `rejected_remaining` before confirming.

## Record confirmed placements

Use the placements endpoint with the same preview and confirmation steps. Each row needs a `reg_no` that is already SELECTED for this job. Confirmation creates the placement record and changes the application to PLACED.

| Column | Value |
| --- | --- |
| ctc | Positive for full-time roles. Defaults to the job CTC if blank. |
| stipend | Positive for paid internships. Use the same units as the job. |
| location | Optional text. Supply it only once across this column and the JSON object. |
| placement_details | Optional JSON object. For an unpaid internship use `{"unpaid":true}` and leave compensation blank. |

Use one visible worksheet with headers in row 1 and up to 2,000 data rows. Upload a values-only `.xlsx` up to 5 MiB. Remove hidden rows, formulas, duplicate registration numbers and extra columns before uploading.
