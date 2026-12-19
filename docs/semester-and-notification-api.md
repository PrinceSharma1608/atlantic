# Semester entry and student notifications

## Database rollout

Before deploying this backend, apply [staff_onboarding.sql](../database/staff_onboarding.sql) once if staff onboarding has not yet been installed, then apply [semester_settings.sql](../database/semester_settings.sql). Both target the existing PostgreSQL schema. Django does not manage these tables.

The semester script seeds the previous weights for semesters 1–5 only where grades already exist and a program and admission year are known. The seeded rows are closed. Rerunning the script preserves TPO edits. No change to the job postings table is necessary.

## TPO semester settings

Use a TPO bearer token. `GET /api/tpo/semesters/?batch_year=2024&program_id=1` lists the settings. Both filters are optional. Batch means admission year. Each program ID identifies a branch and specialization.

Send `POST /api/tpo/semesters/` to create or update one setting. The numbers below are examples.

```json
{
  "batch_year": 2024,
  "program_id": 1,
  "semester": 6,
  "credits": 22.5,
  "enabled": true
}
```

Credits must be positive with up to two decimal places. New settings default to enabled. To close entry, send the same year, program and semester with `"enabled": false`. Omit credits to retain the existing weight. The response includes `academics_updated`, the number of affected academic records recalculated.

## Students

`GET /api/biodata/academic/` includes `available_semesters` with semester numbers and credits for enabled, unfilled entries. A missing batch, program or configuration leaves no open entries. Existing grades remain visible in `semester_results`.

Send `POST /api/biodata/academic/` with a student bearer token.

```json
{"semester_results": [{"semester": 6, "sgpa": 8.75}]}
```

An unopened new grade rejects the entire request with HTTP 400. Previously entered grades stay unchanged. Corrections use the existing TPO profile workflow.

CGPA equals the sum of each recorded SGPA multiplied by its semester credits, divided by the sum of credits for those grades. The result rounds half up to two decimal places. Closed semesters still count. Adding a grade or changing its credit weight resets verification. If a historical grade lacks a weight, configure it before accepting more grades. During reweighting an incomplete set of weights leaves the affected CGPA null until all weights are available.

## Notifications

`GET /api/notifications/?limit=50&offset=0` returns `notifications` and `has_more` for the authenticated student. The default limit is 50 and the maximum is 100. Results include announcements and placement notifications, newest first. The feed includes broadcasts marked `{"all": true}` and messages addressed to the student's registration number in `reg_nos`. Each item contains `notification_id`, `type`, `title`, `message` and `created_at`. The endpoint does not change read status.
