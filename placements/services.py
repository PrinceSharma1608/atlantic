"""Student-side placement services.

Job and application mutations lock the job first, then its application.
All student-facing application access is scoped to the authenticated registration number.
"""

import json
from collections import defaultdict
import math
from decimal import Decimal

from django.core.exceptions import ValidationError as DjangoValidationError
from django.core.serializers.json import DjangoJSONEncoder
from django.core.validators import URLValidator, validate_email
from django.db import transaction
from django.db.models import OuterRef, Subquery
from django.utils import timezone
from django.utils.dateparse import parse_date
from rest_framework.exceptions import NotFound, PermissionDenied

from database.models import (
    JobApplications,
    JobPostings,
    StudentAcademics,
    StudentPlacements,
    StudentQualifications,
    StudentResumes,
    QualificationDocuments,
    Students,
)

VISIBLE_JOB_STATUSES = ("PUBLISHED", "CLOSED", "COMPLETED")
ACTIVE_JOB_STATUSES = ("PUBLISHED", "CLOSED")
EDITABLE_STATUSES = ("APPLIED", "SHORTLISTED")
UPDATE_ALLOWED_STATUSES = (*EDITABLE_STATUSES, "SELECTED", "PLACED")


def check_eligibility(reg_no, job):
    return batch_eligibility([reg_no], job, for_application=True)[reg_no]


def batch_eligibility(reg_nos, job, *, for_application=False):
    """Load student facts in sets so a spreadsheet does not query per applicant."""
    criteria = job.eligibility_criteria or {}
    facts = _eligibility_facts(reg_nos, [criteria])
    return {reg: _evaluate_eligibility(job, criteria, *facts[reg],
                                      for_application=for_application) for reg in reg_nos}


def eligible_job_ids(reg_no, jobs, *, academics=None):
    """Reuse one student's facts across the open dashboard recommendations."""
    if not jobs:
        return set()
    facts = _eligibility_facts(
        [reg_no], [job.eligibility_criteria or {} for job in jobs], academics=academics,
    )[reg_no]
    return {job.job_id for job in jobs if _evaluate_eligibility(
        job, job.eligibility_criteria or {}, *facts, for_application=True
    )["is_eligible"]}


def _eligibility_facts(reg_nos, rules, *, academics=None):
    if academics is None:
        academics = StudentAcademics.objects.select_related("program").in_bulk(reg_nos)
    resumes = set()
    if any(c.get("require_resume") for c in rules):
        resumes = set(StudentResumes.objects.filter(
            reg_no_id__in=reg_nos
        ).values_list("reg_no_id", flat=True))
    qualifications = defaultdict(list)
    proof = any(c.get("require_verified_documents") for c in rules)
    cutoffs = {"min_10th_percentage", "min_12th_percentage", "min_diploma_percentage"}
    if proof or any(cutoffs.intersection(c) for c in rules):
        for item in StudentQualifications.objects.filter(reg_no_id__in=reg_nos):
            qualifications[item.reg_no_id].append(item)
    documented = set()
    if proof:
        documented = set(QualificationDocuments.objects.filter(
            qualification__reg_no_id__in=reg_nos
        ).values_list("qualification_id", flat=True))
    offers = defaultdict(list)
    if any(c.get("placement_rule") or c.get("allow_placed_students") is False for c in rules):
        for reg_no, ctc in StudentPlacements.objects.filter(
            reg_no__in=reg_nos
        ).values_list("reg_no", "ctc"):
            offers[reg_no].append(ctc)
    return {
        reg_no: (academics.get(reg_no), reg_no in resumes, qualifications[reg_no],
                 documented, offers[reg_no])
        for reg_no in reg_nos
    }


def _evaluate_eligibility(job, criteria, academic, has_resume, qualifications, documented, placements,
                          *, for_application=False):
    reasons = []
    defer_verification = for_application and criteria.get("allow_unverified_students") is True
    verified = bool(academic and academic.effective_verification)
    require_profile = (criteria.get("require_verified_profile")
                       or criteria.get("allow_unverified_students") is False)
    if require_profile and not verified and not defer_verification:
        reasons.append("Verified academic profile required")
    if criteria.get("require_verified_cgpa", "min_cgpa" in criteria):
        if defer_verification and "min_cgpa" not in criteria and (not academic or academic.cgpa is None):
            reasons.append("CGPA is not available")
        elif not defer_verification and (not verified or academic.cgpa is None):
            reasons.append("Verified CGPA required")
    if criteria.get("require_resume") and not has_resume:
        reasons.append("Resume required")

    if "graduation_batches" in criteria:

        if (
            not academic
            or academic.graduation_year
            not in criteria["graduation_batches"]
        ):
            reasons.append("Graduation batch is not eligible")
    if "eligible_degrees" in criteria:
        if (
            not academic
            or not academic.program
            or academic.program.degree_id
            not in criteria["eligible_degrees"]
        ):
            reasons.append("Degree is not eligible")

    if "eligible_programs" in criteria:

        if (
            not academic
            or academic.program_id
            not in criteria["eligible_programs"]
        ):
            reasons.append("Program is not eligible")

    if "min_cgpa" in criteria:

        required = Decimal(str(criteria["min_cgpa"]))
        actual = academic.cgpa if academic else None

        if actual is None:
            reasons.append("CGPA is not available")

        elif actual < required:
            reasons.append(
                f"Minimum CGPA required: {required}. "
                f"Your CGPA: {actual}"
            )

    academic_limits = {
        "max_active_backlogs": "active_backlogs",
        "max_total_backlogs": "total_backlogs",
        "max_education_gap_years": "education_gap_years"
    }
    for criterion, field in academic_limits.items():
        if criterion not in criteria:
            continue
        actual = getattr(academic, field, None)
        maximum = criteria[criterion]
        if actual is None:
            reasons.append(f"{field} is not available")
        elif actual > maximum:
            reasons.append(
                f"Maximum {field.replace('_', ' ')} "
                f"allowed: {maximum}. Yours: {actual}"
            )
    if criteria.get("allow_lateral_entry") is False:
        if not academic or academic.lateral_entry is None:
            reasons.append("Lateral entry information is missing")
        elif academic.lateral_entry:
            reasons.append("Lateral entry students are not eligible")
    qualification_criteria = {
        "min_10th_percentage": "CLASS_10",
        "min_12th_percentage": "CLASS_12",
        "min_diploma_percentage": "DIPLOMA"
    }
    require_documents = criteria.get("require_verified_documents")
    if require_documents:
        if defer_verification and (not qualifications or any(q.pk not in documented for q in qualifications)):
            reasons.append("Qualifications with supporting documents required")
        elif not defer_verification and (not qualifications or any(
                q.verified != 1 or q.pk not in documented for q in qualifications)):
            reasons.append("Verified qualifications with supporting documents required")

    for criterion, qualification_type in qualification_criteria.items():
        if criterion not in criteria:
            continue
        required = Decimal(str(criteria[criterion]))
        matching = [
            q for q in qualifications
            if q.qualification_type == qualification_type
        ]
        if (
            qualification_type == "DIPLOMA"
            and not matching
            and academic
            and academic.lateral_entry == 0
        ):
            continue
        if require_documents is not False and not defer_verification:
            matching = [q for q in matching if q.verified == 1]
            if not matching:
                reasons.append(f"Verified {qualification_type} percentage required")
                continue
        percentages = [
            q.percentage for q in matching
            if q.percentage is not None
        ]
        if not percentages:
            reasons.append(
                f"{qualification_type} percentage is not available"
            )

        elif max(percentages) < required:
            reasons.append(
                f"Minimum {qualification_type} percentage: "
                f"{required}. Yours: {max(percentages)}"
            )
    is_placed = bool(placements)
    highest_ctc = max(
        (ctc for ctc in placements if ctc is not None),
        default=None
    )
    if is_placed:
        rule = criteria.get("placement_rule")
        if not rule:

            if criteria.get("allow_placed_students") is False:
                reasons.append(
                    "Already placed students are not eligible"
                )
        else:
            rule_type = rule.get("type")

            if rule_type == "UNPLACED_ONLY":

                reasons.append(
                    "Only unplaced students are eligible"
                )
            elif rule_type == "ALLOW_ALL":
                pass
            elif rule_type in (
                "PACKAGE_MULTIPLIER",
                "PACKAGE_INCREMENT",
                "MINIMUM_PACKAGE"
            ):

                value = Decimal(str(rule["value"]))

                required_ctc = None

                if rule_type == "MINIMUM_PACKAGE":

                    required_ctc = value

                elif highest_ctc is None:

                    reasons.append(
                        "Previous placement CTC is not available"
                    )

                elif rule_type == "PACKAGE_MULTIPLIER":

                    required_ctc = highest_ctc * value

                elif rule_type == "PACKAGE_INCREMENT":

                    required_ctc = highest_ctc + value

                if required_ctc is not None:

                    if job.ctc is None:

                        reasons.append(
                            "Job CTC is not available"
                        )

                    elif job.ctc < required_ctc:

                        reasons.append(
                            f"Minimum eligible package: "
                            f"{required_ctc / 100000:.2f} LPA. "
                            f"Offered package: "
                            f"{job.ctc / 100000:.2f} LPA"
                        )

            else:

                reasons.append("Invalid placement eligibility rule")

    # ========================================
    # FINAL RESULT
    # ========================================

    return {
        "is_eligible": len(reasons) == 0,
        "reasons": reasons
    }

def require_eligibility(reg_no, job):

    result = check_eligibility(reg_no, job)

    if not result["is_eligible"]:
        raise PermissionDenied({
            "message": "You are not eligible for this job",
            "reasons": result["reasons"]
        })

    return result

def get_student_biodata(reg_no):

    student = Students.objects.select_related(
        "studentpersonal", "studentacademics__program__degree",
    ).get(reg_no=reg_no)
    return biodata_from_student(student)


def biodata_from_student(student):
    personal = getattr(student, "studentpersonal", None)
    academic = getattr(student, "studentacademics", None)

    program = getattr(academic, "program", None)
    degree = getattr(program, "degree", None)

    biodata = {
        "reg_no": student.reg_no,
        "name": student.name,
        "email": student.email,

        "program_id": getattr(academic, "program_id", None),
        "degree_id": getattr(program, "degree_id", None),
        "degree_name": getattr(degree, "degree_name", None),
        "degree_code": getattr(degree, "degree_code", None),
        "specialization": getattr(program, "specialization", None),
        "mode": getattr(program, "mode", None)
    }

    personal_fields = [
        "personal_email",
        "phone_no",
        "whatsapp_no",
        "date_of_birth",
        "gender"
    ]

    academic_fields = [
        "admission_year",
        "graduation_year",
        "cgpa",
        "active_backlogs",
        "total_backlogs",
        "lateral_entry",
        "education_gap_years",
    ]

    for field in personal_fields:
        biodata[field] = getattr(personal, field, None)

    for field in academic_fields:
        biodata[field] = getattr(academic, field, None)
    biodata["profile_verified"] = academic.effective_verification if academic else 0

    return json.loads(
        json.dumps(biodata, cls=DjangoJSONEncoder)
    )

BIODATA_FIELD_TYPES = {
    "email": "email",
    "personal_email": "email",
    "phone_no": "tel",
    "whatsapp_no": "tel",
    "date_of_birth": "date",

    "program_id": "number",
    "degree_id": "number",
    "admission_year": "number",
    "graduation_year": "number",
    "cgpa": "number",
    "active_backlogs": "number",
    "total_backlogs": "number",
    "education_gap_years": "number",

    "lateral_entry": "boolean",
    "profile_verified": "number"
}

def get_field_type(field):

    if field.get("source") == "biodata":
        return BIODATA_FIELD_TYPES.get(
            field["field"], "text"
        )

    return field.get("type", "text")

def is_missing(value):

    return (
        value is None
        or (isinstance(value, str) and not value.strip())
        or (isinstance(value, list) and not value)
    )

def get_job_form_fields(job):

    fields = list(job.application_fields or [])

    update_ids = []
    field_ids = set()

    for update in job.updates or []:

        fields.extend(update.get("fields", []))
        update_ids.append(update["update_id"])

    for field in fields:

        field_id = field["id"]

        if field_id in field_ids:
            raise ValueError(
                f"Duplicate field ID: {field_id}"
            )

        field_ids.add(field_id)

    return fields, update_ids

def validate_application_answer(field, value):

    field_id = field["id"]
    label = field.get("label", field_id)
    required = field.get("required", False)

    field_type = get_field_type(field)

    if is_missing(value):

        if required:
            raise ValueError(f"{label} is required")

        return None

    if field_type in ("text", "textarea", "tel"):

        if not isinstance(value, str):
            raise ValueError(f"Invalid value for {label}")

        value = value.strip()

    elif field_type == "number":

        if type(value) not in (int, float):
            raise ValueError(f"{label} must be a number")

        if isinstance(value, float) and not math.isfinite(value):
            raise ValueError(f"Invalid number for {label}")

    elif field_type == "email":

        if not isinstance(value, str):
            raise ValueError(f"Invalid email for {label}")

        try:
            validate_email(value)

        except DjangoValidationError:
            raise ValueError(f"Invalid email for {label}")

    elif field_type == "url":

        if not isinstance(value, str):
            raise ValueError(f"Invalid URL for {label}")

        try:
            URLValidator(schemes=["http", "https"])(value)

        except DjangoValidationError:
            raise ValueError(f"Invalid URL for {label}")

    elif field_type == "date":

        try:

            if not isinstance(value, str) or not parse_date(value):
                raise ValueError

        except (ValueError, TypeError):
            raise ValueError(f"Invalid date for {label}")

    elif field_type in ("select", "radio"):

        if not isinstance(value, str) or value not in field.get("options", []):
            raise ValueError(f"Invalid option for {label}")

    elif field_type == "multiselect":

        if not isinstance(value, list):
            raise ValueError(f"{label} must be a list")

        options = field.get("options", [])

        for item in value:

            if not isinstance(item, str) or item not in options:
                raise ValueError(f"Invalid option for {label}")

        if len(value) != len(set(value)):
            raise ValueError(f"Duplicate options for {label}")

    elif field_type in ("boolean", "checkbox"):

        if type(value) is not bool:
            raise ValueError(f"{label} must be true or false")

    else:

        raise ValueError(
            f"Unsupported field type: {field_type}"
        )

    return value


# ============================================
# JOB LISTING AND APPLICATION WINDOWS
# ============================================

def is_application_open(job):
    return bool(
        job.status == "PUBLISHED"
        and job.opens_at is not None
        and job.closes_at is not None
        and job.opens_at <= timezone.now() < job.closes_at
    )


def job_edit_window_open(job):
    # No edit start time; TPO's boolean and closing deadline control editing.
    return bool(
        job.edit_allowed
        and job.edit_closes_at is not None
        and timezone.now() < job.edit_closes_at
        and job.status in ACTIVE_JOB_STATUSES
    )


def get_all_jobs(limit=None, offset=0):
    jobs = JobPostings.objects.filter(
        status__in=VISIBLE_JOB_STATUSES
    ).order_by("-created_at", "-job_id")
    if limit is not None:
        jobs = jobs[offset:offset + limit]

    return [
        {
            "job_id": job.job_id,
            "company_name": job.company_name,
            "job_title": job.job_title,
            "job_description": job.job_description,
            "ctc": job.ctc,
            "job_details": job.job_details,
            "eligibility_criteria": job.eligibility_criteria,
            "recruitment_timeline": job.recruitment_timeline,
            "updates": job.updates,
            "opens_at": job.opens_at,
            "closes_at": job.closes_at,
            "status": job.status,
            "created_at": job.created_at,
            "updated_at": job.updated_at,
            "is_application_open": is_application_open(job),
            "edit_allowed": job.edit_allowed,
            "edit_closes_at": job.edit_closes_at,
            "edit_window_open": job_edit_window_open(job),
        }
        for job in jobs
    ]


# ============================================
# SHARED APPLICATION FORM LOGIC
# ============================================

def prepare_existing_fields(fields, biodata, answers, editable):
    result = []

    for field in fields:
        field_id = field["id"]
        value = answers.get(field_id)
        readonly = not editable

        if field.get("source") == "biodata":
            biodata_field = field["field"]
            database_value = biodata.get(biodata_field)

            if field_id not in answers:
                value = database_value
            if not is_missing(database_value) or biodata_field == "profile_verified":
                readonly = True

        result.append({
            **field,
            "type": get_field_type(field),
            "value": value,
            "readonly": readonly,
        })

    return result


def merge_application_answers(
    reg_no,
    fields,
    existing_answers,
    submitted_answers,
    partial=False,
    reject_unknown=True,
):
    """Validate only the permitted fields; retain all other saved answers."""
    if not isinstance(submitted_answers, dict):
        raise ValueError("Answers must be a JSON object")

    allowed_fields = {field["id"] for field in fields}
    unknown_fields = set(submitted_answers) - allowed_fields

    if unknown_fields and reject_unknown:
        raise ValueError(
            f"Unknown fields: {', '.join(sorted(unknown_fields))}"
        )

    biodata = get_student_biodata(reg_no)
    merged_answers = dict(existing_answers or {})

    for field in fields:
        field_id = field["id"]

        if partial and field_id not in submitted_answers:
            continue

        if field.get("source") == "biodata":
            biodata_field = field["field"]
            database_value = biodata.get(biodata_field)

            # Ignore client attempts to override existing biodata.
            if not is_missing(database_value):
                merged_answers.setdefault(field_id, database_value)
                continue

            if biodata_field == "profile_verified":
                if field.get("required", False):
                    raise ValueError(
                        "Profile verification information is unavailable"
                    )

                merged_answers[field_id] = None
                continue

        value = submitted_answers.get(
            field_id, merged_answers.get(field_id)
        )

        merged_answers[field_id] = validate_application_answer(
            field, value
        )

    return merged_answers


def load_application_form(reg_no, job):
    # Both the initial form GET and POST enforce eligibility.
    require_eligibility(reg_no, job)

    biodata = get_student_biodata(reg_no)
    fields, _ = get_job_form_fields(job)

    application = JobApplications.objects.filter(
        job_id=job.job_id, reg_no_id=reg_no
    ).first()

    application_open = is_application_open(job)
    answers = (application.answers or {}) if application else {}

    form_fields = prepare_existing_fields(
        fields, biodata, answers, editable=application is None
    )

    return {
        "job_id": job.job_id,
        "company_name": job.company_name,
        "job_title": job.job_title,
        "is_eligible": True,
        "is_application_open": application_open,
        "already_applied": application is not None,
        "application_status": application.status if application else None,
        "can_apply": application_open and application is None,
        "application_fields": form_fields,
        "edit_allowed": job.edit_allowed,
        "edit_closes_at": job.edit_closes_at,
        "can_edit": bool(application and can_edit_application(application, job)),
    }


@transaction.atomic
def submit_application(reg_no, job_id, submitted_answers):
    job = JobPostings.objects.select_for_update().filter(
        job_id=job_id, status__in=VISIBLE_JOB_STATUSES
    ).first()

    if not job:
        raise NotFound("Job not found")

    # Use the same student lock as TPO confirmation across concurrent jobs.
    if not Students.objects.select_for_update().filter(reg_no=reg_no, is_active=True).first():
        raise PermissionDenied("Inactive student")
    require_eligibility(reg_no, job)

    if not is_application_open(job):
        raise ValueError("Applications are closed")

    if JobApplications.objects.filter(
        job_id=job_id, reg_no_id=reg_no
    ).exists():
        raise ValueError("You have already applied for this job")

    fields, update_ids = get_job_form_fields(job)

    # Keep the original endpoint's behavior of ignoring unknown answer keys.
    final_answers = merge_application_answers(
        reg_no, fields, {}, submitted_answers, reject_unknown=False
    )

    now = timezone.now()

    return JobApplications.objects.create(
        job_id=job_id,
        reg_no_id=reg_no,
        answers=final_answers,
        status="APPLIED",
        current_round=None,
        status_history=[{
            "status": "APPLIED",
            "round_id": None,
            "timestamp": now.isoformat(),
            "performed_by": reg_no,
            "performed_by_role": "student",
        }],
        completed_updates=update_ids,
        edit_allowed=False,  # Legacy per-application field, not an edit gate.
        applied_at=now,
        updated_at=now,
        withdrawn_at=None,
    )


# ============================================
# APPLICATION MANAGEMENT
# ============================================

def can_edit_application(application, job):
    return (
        job_edit_window_open(job)
        and application.status in EDITABLE_STATUSES
    )


def can_withdraw_application(application, job):
    return (
        application.status in ("APPLIED", "SHORTLISTED")
        and job.status in ACTIVE_JOB_STATUSES
    )


def get_owned_application(reg_no, job_id, lock=False):
    """Only call with lock=True inside transaction.atomic."""
    if lock:
        # Same lock order as the TPO services: job, then application.
        job = JobPostings.objects.select_for_update().filter(
            job_id=job_id
        ).first()

        if job is None:
            raise NotFound("Application not found")

        application = JobApplications.objects.select_for_update().filter(
            reg_no_id=reg_no, job_id=job_id
        ).first()
    else:
        application = JobApplications.objects.select_related("job").filter(
            reg_no_id=reg_no, job_id=job_id
        ).first()
        job = application.job if application else None

    if application is None:
        raise NotFound("Application not found")

    return application, job


def get_pending_updates(application, job):
    if (
        application.status not in UPDATE_ALLOWED_STATUSES
        or job.status not in ACTIVE_JOB_STATUSES
    ):
        return []

    completed = application.completed_updates or []

    return [
        update for update in job.updates or []
        if update["update_id"] not in completed
    ]


def get_completed_application_fields(application, job):
    fields = list(job.application_fields or [])
    completed = application.completed_updates or []

    for update in job.updates or []:
        if update["update_id"] in completed:
            fields.extend(update.get("fields", []))

    return fields


def can_decline_offer(application, job):
    return application.status == "SELECTED" and job.status in ACTIVE_JOB_STATUSES


def application_summary(application, job, confirmed_ctc=None):
    current_round = next(
        (
            item for item in job.recruitment_timeline or []
            if item["round_id"] == application.current_round
        ),
        None,
    )

    return {
        "application_id": application.application_id,
        "job_id": job.job_id,
        "company_name": job.company_name,
        "job_title": job.job_title,
        "ctc": confirmed_ctc if application.status == "PLACED" else job.ctc,
        "advertised_ctc": job.ctc,
        "confirmed_ctc": confirmed_ctc,
        "job_status": job.status,
        "status": application.status,
        "current_round": current_round,
        "current_round_id": application.current_round,
        "applied_at": application.applied_at,
        "updated_at": application.updated_at,
        "withdrawn_at": application.withdrawn_at,
        "edit_allowed": job.edit_allowed,
        "edit_closes_at": job.edit_closes_at,
        "can_edit": can_edit_application(application, job),
        "can_withdraw": can_withdraw_application(application, job),
        "can_decline_offer": can_decline_offer(application, job),
        "pending_updates_count": len(get_pending_updates(application, job)),
    }


def get_my_applications(reg_no):
    applications = JobApplications.objects.filter(
        reg_no_id=reg_no
    ).select_related("job").annotate(
        confirmed_ctc=Subquery(StudentPlacements.objects.filter(
            reg_no=reg_no, job_id=OuterRef("job_id")
        ).values("ctc")[:1])
    ).order_by("-applied_at", "-application_id")

    rows = [
        application_summary(application, application.job, application.confirmed_ctc)
        for application in applications
    ]

    return {"total_applications": len(rows), "applications": rows}


def get_application_details(reg_no, job_id):
    application, job = get_owned_application(reg_no, job_id)
    biodata = get_student_biodata(reg_no)
    fields = get_completed_application_fields(application, job)

    confirmed_ctc = StudentPlacements.objects.filter(
        reg_no=reg_no, job_id=job_id
    ).values_list("ctc", flat=True).first()
    return {
        **application_summary(application, job, confirmed_ctc),
        "job_description": job.job_description,
        "job_details": job.job_details,
        "recruitment_timeline": job.recruitment_timeline,
        "answers": application.answers or {},
        "status_history": application.status_history or [],
        "completed_updates": application.completed_updates or [],
        "application_fields": prepare_existing_fields(
            fields,
            biodata,
            application.answers or {},
            can_edit_application(application, job),
        ),
    }


@transaction.atomic
def manage_application(reg_no, job_id, data):
    if not isinstance(data, dict):
        raise ValueError("Invalid request body")

    application, job = get_owned_application(reg_no, job_id, lock=True)
    action = data.get("action")

    if action == "EDIT":
        if set(data) != {"action", "answers"}:
            raise ValueError("Provide action and answers only")

        if not can_edit_application(application, job):
            raise PermissionDenied("Application editing is not allowed")

        fields = get_completed_application_fields(application, job)
        application.answers = merge_application_answers(
            reg_no, fields, application.answers, data["answers"], partial=True
        )
        application.updated_at = timezone.now()
        application.save(update_fields=["answers", "updated_at"])

        return {
            "message": "Application updated successfully",
            "application_id": application.application_id,
            "answers": application.answers,
            "updated_at": application.updated_at,
        }

    if action in ("WITHDRAW", "DECLINE_OFFER"):
        if set(data) != {"action"}:
            raise ValueError("Provide action only")

        declining = action == "DECLINE_OFFER"
        if declining and not can_decline_offer(application, job):
            raise PermissionDenied("No pending offer to decline")
        if not declining and not can_withdraw_application(application, job):
            raise PermissionDenied("Application cannot be withdrawn")

        now = timezone.now()
        application.status = "OFFER_DECLINED" if declining else "WITHDRAWN"
        if not declining:
            application.withdrawn_at = now
        application.updated_at = now
        application.status_history = [
            *(application.status_history or []),
            {
                "status": application.status,
                "round_id": application.current_round,
                "timestamp": now.isoformat(),
                "performed_by": reg_no,
                "performed_by_role": "student",
            },
        ]

        application.save(update_fields=[
            "status", "withdrawn_at", "updated_at", "status_history"
        ])

        return {
            "message": "Offer declined" if declining else "Application withdrawn successfully",
            "application_id": application.application_id,
            "status": application.status,
        }

    raise ValueError("Action must be EDIT, WITHDRAW or DECLINE_OFFER")


# ============================================
# ADDITIONAL INFORMATION
# ============================================

def get_application_updates(reg_no, job_id):
    application, job = get_owned_application(reg_no, job_id)
    pending = get_pending_updates(application, job)
    biodata = get_student_biodata(reg_no)

    updates = [
        {
            "update_id": update["update_id"],
            "created_at": update.get("created_at"),
            "fields": prepare_existing_fields(
                update.get("fields", []), biodata, application.answers or {}, True
            ),
        }
        for update in pending
    ]

    return {
        "job_id": job_id,
        "application_id": application.application_id,
        "total_pending_updates": len(updates),
        "updates": updates,
    }


@transaction.atomic
def submit_application_update(reg_no, job_id, data):
    if not isinstance(data, dict) or set(data) != {"update_id", "answers"}:
        raise ValueError("Provide update_id and answers")

    update_id = data["update_id"]
    if type(update_id) is not int or update_id <= 0:
        raise ValueError("Invalid update ID")

    application, job = get_owned_application(reg_no, job_id, lock=True)

    if (
        application.status not in UPDATE_ALLOWED_STATUSES
        or job.status not in ACTIVE_JOB_STATUSES
    ):
        raise PermissionDenied("Additional information cannot be submitted")

    completed = list(application.completed_updates or [])
    if update_id in completed:
        raise ValueError("Update already submitted")

    update = next(
        (item for item in job.updates or [] if item["update_id"] == update_id),
        None,
    )

    if update is None:
        raise NotFound("Update not found")

    # Prevent malformed or conflicting field definitions from overwriting
    # original answers. The TPO service also validates all field IDs.
    get_job_form_fields(job)
    new_fields = update.get("fields", [])
    application.answers = merge_application_answers(
        reg_no, new_fields, application.answers, data["answers"]
    )

    completed.append(update_id)
    application.completed_updates = completed
    application.updated_at = timezone.now()

    application.save(update_fields=[
        "answers", "completed_updates", "updated_at"
    ])

    return {
        "message": "Additional information submitted successfully",
        "application_id": application.application_id,
        "update_id": update_id,
        "completed_updates": completed,
        "pending_updates_count": len(get_pending_updates(application, job)),
    }


# ============================================
# CONFIRMED PLACEMENTS
# ============================================

def get_my_placements(reg_no):
    placements = StudentPlacements.objects.filter(
        reg_no=reg_no
    ).select_related("job").order_by("-placed_at", "-placement_id")

    rows = [
        {
            "placement_id": placement.placement_id,
            "job_id": placement.job_id,
            "company_name": placement.job.company_name,
            "job_title": placement.job.job_title,
            "ctc": placement.ctc,
            "advertised_ctc": placement.job.ctc,
            "confirmed_ctc": placement.ctc,
            "stipend": placement.stipend,
            "placement_details": placement.placement_details,
            "placed_at": placement.placed_at,
        }
        for placement in placements
    ]

    return {
        "is_placed": bool(rows),
        "total_placements": len(rows),
        "highest_ctc": max(
            (row["ctc"] for row in rows if row["ctc"] is not None and row["ctc"] > 0),
            default=None,
        ),
        "placements": rows,
    }
