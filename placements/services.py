from django.utils import timezone
from database.models import JobPostings
from decimal import Decimal

from database.models import (
    StudentAcademics,
    StudentQualifications,
    StudentPlacements
)




def get_all_jobs():

    now = timezone.now()

    jobs = (
        JobPostings.objects
        .filter(status__in=["PUBLISHED", "CLOSED", "COMPLETED"])
        .order_by("-created_at")
    )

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
            "is_application_open": (
                job.status == "PUBLISHED"
                and job.opens_at is not None
                and job.closes_at is not None
                and job.opens_at <= now < job.closes_at
            )
        }
        for job in jobs
    ]



def check_eligibility(reg_no, job):

    criteria = job.eligibility_criteria or {}
    reasons = []

    academic = (
        StudentAcademics.objects
        .select_related("program")
        .filter(reg_no=reg_no)
        .first()
    )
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
    qualifications = list(
        StudentQualifications.objects.filter(reg_no=reg_no)
    )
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
    placements = list(
        StudentPlacements.objects
        .filter(reg_no=reg_no)
        .values_list("ctc", flat=True)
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


import json
import math

from django.core.exceptions import ValidationError
from django.core.serializers.json import DjangoJSONEncoder
from django.core.validators import validate_email, URLValidator
from django.db import transaction
from django.utils import timezone
from django.utils.dateparse import parse_date

from rest_framework.exceptions import PermissionDenied, NotFound

from database.models import (
    Students,
    StudentPersonal,
    StudentAcademics,
    JobPostings,
    JobApplications
)


# ============================================
# ELIGIBILITY ENFORCEMENT
# ============================================

def require_eligibility(reg_no, job):

    result = check_eligibility(reg_no, job)

    if not result["is_eligible"]:
        raise PermissionDenied({
            "message": "You are not eligible for this job",
            "reasons": result["reasons"]
        })

    return result


# ============================================
# FETCH STUDENT BIODATA
# ============================================

def get_student_biodata(reg_no):

    student = Students.objects.get(reg_no=reg_no)

    personal = StudentPersonal.objects.filter(
        reg_no=reg_no
    ).first()

    academic = (
        StudentAcademics.objects
        .select_related("program__degree")
        .filter(reg_no=reg_no)
        .first()
    )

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
        "profile_verified"
    ]

    for field in personal_fields:
        biodata[field] = getattr(personal, field, None)

    for field in academic_fields:
        biodata[field] = getattr(academic, field, None)

    return json.loads(
        json.dumps(biodata, cls=DjangoJSONEncoder)
    )


# ============================================
# BIODATA FIELD TYPES
# ============================================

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
    "profile_verified": "boolean"
}


def get_field_type(field):

    if field.get("source") == "biodata":
        return BIODATA_FIELD_TYPES.get(
            field["field"], "text"
        )

    return field.get("type", "text")


# ============================================
# CHECK APPLICATION WINDOW
# ============================================

def is_application_open(job):

    now = timezone.now()

    return (
        job.status == "PUBLISHED"
        and job.opens_at is not None
        and job.closes_at is not None
        and job.opens_at <= now < job.closes_at
    )


# ============================================
# CHECK MISSING VALUES
# ============================================

def is_missing(value):

    return (
        value is None
        or (isinstance(value, str) and not value.strip())
        or (isinstance(value, list) and not value)
    )


# ============================================
# FETCH DYNAMIC FORM FIELDS
# ============================================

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


# ============================================
# GET: LOAD APPLICATION FORM
# ============================================

def load_application_form(reg_no, job):

    # Check eligibility before fetching form data.
    require_eligibility(reg_no, job)

    biodata = get_student_biodata(reg_no)

    fields, _ = get_job_form_fields(job)

    existing_application = (
        JobApplications.objects.filter(
            job_id=job.job_id,
            reg_no_id=reg_no
        ).first()
    )

    form_fields = []

    for field in fields:

        field_id = field["id"]
        source = field.get("source", "custom")

        value = None
        readonly = False

        if source == "biodata":

            biodata_field = field["field"]

            value = biodata.get(biodata_field)

            if not is_missing(value):
                readonly = True

            # Verification cannot be self-declared.
            if biodata_field == "profile_verified":
                readonly = True

        if existing_application:

            value = existing_application.answers.get(
                field_id, value
            )

            readonly = True

        form_fields.append({
            **field,
            "type": get_field_type(field),
            "value": value,
            "readonly": readonly
        })

    application_open = is_application_open(job)

    return {
        "job_id": job.job_id,
        "company_name": job.company_name,
        "job_title": job.job_title,

        "is_eligible": True,
        "is_application_open": application_open,

        "already_applied": existing_application is not None,

        "application_status": (
            existing_application.status
            if existing_application else None
        ),

        "can_apply": (
            application_open
            and existing_application is None
        ),

        "application_fields": form_fields
    }


# ============================================
# VALIDATE SUBMITTED ANSWERS
# ============================================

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

        except ValidationError:
            raise ValueError(f"Invalid email for {label}")

    elif field_type == "url":

        if not isinstance(value, str):
            raise ValueError(f"Invalid URL for {label}")

        try:
            URLValidator(schemes=["http", "https"])(value)

        except ValidationError:
            raise ValueError(f"Invalid URL for {label}")

    elif field_type == "date":

        try:

            if not isinstance(value, str) or not parse_date(value):
                raise ValueError

        except (ValueError, TypeError):
            raise ValueError(f"Invalid date for {label}")

    elif field_type in ("select", "radio"):

        if value not in field.get("options", []):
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
# POST: SUBMIT APPLICATION
# ============================================

@transaction.atomic
def submit_application(reg_no, job_id, submitted_answers):

    job = (
        JobPostings.objects
        .select_for_update()
        .filter(
            job_id=job_id,
            status__in=["PUBLISHED", "CLOSED", "COMPLETED"]
        )
        .first()
    )

    if not job:
        raise NotFound("Job not found")

    # Recheck eligibility before accepting anything.
    require_eligibility(reg_no, job)

    if not is_application_open(job):
        raise ValueError("Applications are closed")

    if JobApplications.objects.filter(
        job_id=job_id,
        reg_no_id=reg_no
    ).exists():

        raise ValueError(
            "You have already applied for this job"
        )

    if not isinstance(submitted_answers, dict):
        raise ValueError("Answers must be a JSON object")

    biodata = get_student_biodata(reg_no)

    fields, update_ids = get_job_form_fields(job)

    final_answers = {}

    for field in fields:

        field_id = field["id"]
        source = field.get("source", "custom")

        if source == "biodata":

            biodata_field = field["field"]

            existing_value = biodata.get(biodata_field)

            # Existing database value takes priority.
            # Any override attempt is silently ignored.

            if not is_missing(existing_value):

                final_answers[field_id] = existing_value
                continue

            # Prevent students from self-declaring verification.
            if biodata_field == "profile_verified":

                if field.get("required", False):
                    raise ValueError(
                        "Profile verification information is unavailable"
                    )

                final_answers[field_id] = None
                continue

        # Accept student input for missing biodata
        # and custom application fields.

        submitted_value = submitted_answers.get(field_id)

        final_answers[field_id] = validate_application_answer(
            field,
            submitted_value
        )

    now = timezone.now()

    application = JobApplications.objects.create(

        job_id=job_id,
        reg_no_id=reg_no,

        answers=final_answers,

        status="APPLIED",
        current_round=None,

        status_history=[
            {
                "status": "APPLIED",
                "round_id": None,
                "timestamp": now.isoformat(),
                "performed_by": reg_no
            }
        ],

        completed_updates=update_ids,

        edit_allowed=False,

        applied_at=now,
        updated_at=now,
        withdrawn_at=None
    )

    return application