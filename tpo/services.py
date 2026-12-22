from django.utils import timezone
import re
from decimal import Decimal, InvalidOperation
from django.utils.dateparse import parse_date, parse_datetime
from database.models import Degrees, Programs, JobPostings, JobApplications, StudentPlacements, Students
from rest_framework.exceptions import ValidationError
from django.db.models import Count
from django.db import transaction
from utils.notifications import send_notification, validate_audience
from placements.services import EDITABLE_STATUSES, batch_eligibility, get_pending_updates
from .catalog import company_scope


def is_edit_allowed(job, application=None):
    return bool(job.edit_allowed and job.edit_closes_at
                and timezone.now() < job.edit_closes_at
                and job.status in ('PUBLISHED', 'CLOSED')
                and (application is None or application.status in EDITABLE_STATUSES))


def _edit_deadline(value):
    if value is None:
        return None
    try:
        parsed = parse_datetime(value)
        if parsed is None:
            raise ValueError
        return timezone.make_aware(parsed) if timezone.is_naive(parsed) else parsed
    except (ValueError, TypeError):
        raise ValidationError('Invalid edit_closes_at')


def _validate_edit_config(enabled, deadline, status, check_future=False):
    if type(enabled) is not bool:
        raise ValidationError('edit_allowed must be a boolean')
    if enabled and status == 'COMPLETED':
        raise ValidationError('Completed jobs cannot enable editing')
    if enabled and status != 'DRAFT' and deadline is None:
        raise ValidationError('Editing deadline is required')
    if enabled and check_future and deadline is not None and deadline <= timezone.now():
        raise ValidationError('Editing deadline must be in the future')


@transaction.atomic
def create_job_posting(data, tpo):

    company_name = data.get("company_name")
    job_title = data.get("job_title")
    job_status = data.get("status", "DRAFT")

    if not isinstance(company_name, str) or not company_name.strip():
        raise ValueError("Company name is required")

    if not isinstance(job_title, str) or not job_title.strip():
        raise ValueError("Job title is required")

    if len(company_name) > 255 or len(job_title) > 255:
        raise ValueError("Company name or job title is too long")

    if job_status not in ["DRAFT", "PUBLISHED"]:
        raise ValueError("Invalid job status")

    json_fields = {
        "job_details": dict,
        "eligibility_criteria": dict,
        "application_fields": list,
        "recruitment_timeline": list
    }

    validated_fields = {}

    for field, expected_type in json_fields.items():

        value = data.get(field, expected_type())

        if not isinstance(value, expected_type):
            raise ValueError(f"Invalid format for {field}")

        if field == "eligibility_criteria":
            value = normalize_school_cutoffs(value)
        validated_fields[field] = value

    ctc = data.get("ctc")

    if ctc is not None:
        try:
            ctc = Decimal(str(ctc))

            if (
                not ctc.is_finite()
                or ctc < 0
                or ctc >= Decimal("10000000000")
                or ctc != ctc.quantize(Decimal("0.01"))
            ):
                raise ValueError("Invalid CTC")

        except (InvalidOperation, TypeError):
            raise ValueError("Invalid CTC")

    opens_at = None
    closes_at = None

    for field in ["opens_at", "closes_at"]:

        value = data.get(field)

        if value is None:
            continue

        try:
            parsed_date = parse_datetime(value)

            if parsed_date is None:
                raise ValueError

            if timezone.is_naive(parsed_date):
                parsed_date = timezone.make_aware(parsed_date)

        except (ValueError, TypeError):
            raise ValueError(f"Invalid {field}")

        if field == "opens_at":
            opens_at = parsed_date
        else:
            closes_at = parsed_date

    if opens_at and closes_at and closes_at <= opens_at:
        raise ValueError("Closing date must be after opening date")

    if job_status == "PUBLISHED":

        if not opens_at or not closes_at:
            raise ValueError("Application dates are required")

        if closes_at <= timezone.now():
            raise ValueError("Application deadline has expired")

    validate_job_configuration(ctc=ctc, job_status=job_status,
        eligibility_criteria=validated_fields['eligibility_criteria'],
        application_fields=validated_fields['application_fields'],
        recruitment_timeline=validated_fields['recruitment_timeline'])
    if data.get('job_description') is not None and not isinstance(data['job_description'], str):
        raise ValueError('Invalid job description')

    edit_allowed = data.get('edit_allowed', False)
    edit_closes_at = _edit_deadline(data.get('edit_closes_at', closes_at.isoformat() if closes_at else None))
    if edit_closes_at is None:
        edit_closes_at = closes_at
    _validate_edit_config(edit_allowed, edit_closes_at, job_status, check_future=True)
    now = timezone.now()

    job = JobPostings.objects.create(
        company_name=company_name.strip(),
        job_title=job_title.strip(),
        job_description=data.get("job_description"),
        ctc=ctc,
        **validated_fields,
        updates=[],
        opens_at=opens_at,
        closes_at=closes_at,
        edit_allowed=edit_allowed,
        edit_closes_at=edit_closes_at,
        status=job_status,
        created_by=tpo,
        created_at=now,
        updated_at=now
    )

    if job.status == "PUBLISHED":
        _notify_job(
            job, "New job opportunity",
            "A new job has been published. Check the posting and eligibility requirements.",
            {"all": True}
        )

    return job


APPLICATION_STATUSES = {
    "APPLIED",
    "SHORTLISTED",
    "REJECTED",
    "WITHDRAWN",
    "SELECTED",
    "PLACED",
    "OFFER_DECLINED"
}

STUDENT_GROUP_FIELDS = {
    "batch",
    "graduation_year",
    "degree",
    "degree_id",
    "program",
    "program_id",
    "specialization"
}

PLACEMENT_GROUP_FIELDS = {
    "company_name",
    "job_type"
}

PLACEMENT_FIELDS = [
    "placement_id",
    "job_id",
    "company_name",
    "job_title",
    "job_type",
    "ctc",
    "stipend",
    "placement_details",
    "placed_at"
]

REPORT_COLUMNS = {
    "reg_no",
    "name",
    "email",
    "batch",
    "graduation_year",
    "degree_id",
    "degree",
    "program_id",
    "program",
    "specialization",
    "cgpa",
    "active_backlogs",
    "total_backlogs",
    "placement_status",
    *PLACEMENT_FIELDS
}

BIODATA_FIELDS = {
    "reg_no",
    "name",
    "email",
    "personal_email",
    "phone_no",
    "whatsapp_no",
    "date_of_birth",
    "gender",
    "program_id",
    "degree_id",
    "degree_name",
    "degree_code",
    "specialization",
    "mode",
    "admission_year",
    "graduation_year",
    "cgpa",
    "active_backlogs",
    "total_backlogs",
    "lateral_entry",
    "education_gap_years",
    "profile_verified"
}


SUPPORTED_FIELD_TYPES = {
    "text",
    "textarea",
    "number",
    "email",
    "url",
    "tel",
    "date",
    "select",
    "multiselect",
    "radio",
    "checkbox",
    "boolean"
}


PLACEMENT_RULES = {
    "UNPLACED_ONLY",
    "ALLOW_ALL",
    "PACKAGE_MULTIPLIER",
    "PACKAGE_INCREMENT",
    "MINIMUM_PACKAGE"
}


# ============================================
# COMMON VALIDATORS
# ============================================

def validate_number(value, field, minimum=0, maximum=None):

    if type(value) not in (int, float, Decimal):
        raise ValueError(f"{field} must be a number")

    try:
        number = Decimal(str(value))
    except InvalidOperation:
        raise ValueError(f"Invalid {field}")

    if not number.is_finite():
        raise ValueError(f"Invalid {field}")

    if number < minimum:
        raise ValueError(f"{field} cannot be less than {minimum}")

    if maximum is not None and number > maximum:
        raise ValueError(f"{field} cannot exceed {maximum}")

    return number


def validate_integer(value, field, minimum=0, maximum=None):

    if type(value) is not int:
        raise ValueError(f"{field} must be an integer")

    validate_number(value, field, minimum, maximum)


def validate_boolean(value, field):

    if type(value) is not bool:
        raise ValueError(f"{field} must be a boolean")


def validate_text(value, field):

    if not isinstance(value, str) or not value.strip():
        raise ValueError(f"{field} must be a non-empty string")


def validate_id_list(values, field):

    if not isinstance(values, list) or not values:
        raise ValueError(f"{field} must be a non-empty list")

    for value in values:
        validate_integer(value, field, minimum=1)

    if len(values) != len(set(values)):
        raise ValueError(f"Duplicate values in {field}")


# ============================================
# PLACEMENT RULE VALIDATION
# ============================================

def validate_placement_rule(rule):

    if not isinstance(rule, dict):
        raise ValueError("Invalid placement rule")

    if set(rule) - {"type", "value"}:
        raise ValueError("Unknown placement rule fields")

    rule_type = rule.get("type")

    if not isinstance(rule_type, str) or rule_type not in PLACEMENT_RULES:
        raise ValueError("Invalid placement rule type")

    if rule_type in {"UNPLACED_ONLY", "ALLOW_ALL"}:

        if "value" in rule:
            raise ValueError(
                f"{rule_type} does not require a value"
            )

        return

    value = rule.get("value")

    if rule_type == "PACKAGE_MULTIPLIER":

        validate_number(
            value,
            "Package multiplier",
            minimum=1
        )

    else:

        validate_number(
            value,
            "Package amount",
            minimum=0
        )


# ============================================
# ELIGIBILITY CRITERIA VALIDATION
# ============================================

def normalize_school_cutoffs(criteria):
    """Keep the stored keys consistent with the student eligibility checks."""
    criteria = criteria.copy()
    for level in ("10th", "12th"):
        alias = f"min{level}_percentage"
        key = f"min_{level}_percentage"
        if alias not in criteria:
            continue
        value = criteria.pop(alias)
        if key in criteria:
            validate_number(value, alias, maximum=100)
            if criteria[key] != value:
                raise ValueError(f"Conflicting values for {key} and {alias}")
        else:
            criteria[key] = value
    return criteria


def validate_eligibility_criteria(criteria):

    if not isinstance(criteria, dict):
        raise ValueError("Eligibility criteria must be an object")

    verification_flags = {
        "allow_unverified_students",
        "require_verified_profile", "require_verified_cgpa",
        "require_verified_documents", "require_resume",
    }
    allowed_fields = {
        *verification_flags,
        "graduation_batches",
        "eligible_degrees",
        "eligible_programs",
        "min_cgpa",
        "min_10th_percentage",
        "min_12th_percentage",
        "min_diploma_percentage",
        "max_active_backlogs",
        "max_total_backlogs",
        "max_education_gap_years",
        "allow_lateral_entry",
        "allow_placed_students",
        "placement_rule"
    }

    unknown_fields = set(criteria) - allowed_fields

    if unknown_fields:
        raise ValueError(
            f"Unknown eligibility fields: {', '.join(sorted(unknown_fields))}"
        )

    if "graduation_batches" in criteria:

        batches = criteria["graduation_batches"]

        validate_id_list(batches, "Graduation batches")

        for year in batches:
            validate_integer(
                year,
                "Graduation year",
                minimum=2000,
                maximum=2100
            )

    if "eligible_degrees" in criteria:

        degree_ids = criteria["eligible_degrees"]

        validate_id_list(degree_ids, "Eligible degrees")

        existing_ids = set(
            Degrees.objects.filter(
                pk__in=degree_ids
            ).values_list("pk", flat=True)
        )

        invalid_ids = set(degree_ids) - existing_ids

        if invalid_ids:
            raise ValueError(
                f"Invalid degree IDs: {sorted(invalid_ids)}"
            )

    if "eligible_programs" in criteria:

        program_ids = criteria["eligible_programs"]

        validate_id_list(program_ids, "Eligible programs")

        existing_ids = set(
            Programs.objects.filter(
                pk__in=program_ids
            ).values_list("pk", flat=True)
        )

        invalid_ids = set(program_ids) - existing_ids

        if invalid_ids:
            raise ValueError(
                f"Invalid program IDs: {sorted(invalid_ids)}"
            )

    if "min_cgpa" in criteria:

        validate_number(
            criteria["min_cgpa"],
            "Minimum CGPA",
            minimum=0,
            maximum=10
        )

    percentage_fields = [
        "min_10th_percentage",
        "min_12th_percentage",
        "min_diploma_percentage"
    ]

    for field in percentage_fields:

        if field in criteria:
            validate_number(
                criteria[field],
                field,
                minimum=0,
                maximum=100
            )

    integer_fields = [
        "max_active_backlogs",
        "max_total_backlogs",
        "max_education_gap_years"
    ]

    for field in integer_fields:

        if field in criteria:
            validate_integer(criteria[field], field)

    boolean_fields = [
        *verification_flags,
        "allow_lateral_entry",
        "allow_placed_students"
    ]

    for field in boolean_fields:

        if field in criteria:
            validate_boolean(criteria[field], field)

    if (
        "allow_placed_students" in criteria
        and "placement_rule" in criteria
    ):
        raise ValueError(
            "Use either allow_placed_students or placement_rule"
        )

    if "placement_rule" in criteria:
        validate_placement_rule(criteria["placement_rule"])


# ============================================
# DYNAMIC APPLICATION FIELD VALIDATION
# ============================================

def validate_application_fields(fields):

    if not isinstance(fields, list):
        raise ValueError("Application fields must be a list")

    field_ids = set()

    for field in fields:

        if not isinstance(field, dict):
            raise ValueError("Invalid application field")

        field_id = field.get("id")
        label = field.get("label")
        source = field.get("source", "custom")
        required = field.get("required", False)

        validate_text(field_id, "Field ID")
        validate_text(label, "Field label")
        validate_boolean(required, "Required")

        if not re.fullmatch(r"[a-zA-Z_][a-zA-Z0-9_]*", field_id):
            raise ValueError(f"Invalid field ID: {field_id}")

        if field_id in field_ids:
            raise ValueError(f"Duplicate field ID: {field_id}")

        field_ids.add(field_id)

        if source not in ("biodata", "custom"):
            raise ValueError(f"Invalid source for {field_id}")

        if source == "biodata":

            biodata_field = field.get("field")

            if (
                not isinstance(biodata_field, str)
                or biodata_field not in BIODATA_FIELDS
            ):
                raise ValueError(
                    f"Invalid biodata field: {biodata_field}"
                )

            continue

        if field_id in BIODATA_FIELDS:
            raise ValueError(
                f"{field_id} must use biodata as its source"
            )

        field_type = field.get("type")

        if (
            not isinstance(field_type, str)
            or field_type not in SUPPORTED_FIELD_TYPES
        ):
            raise ValueError(
                f"Unsupported field type: {field_type}"
            )

        if field_type in ("select", "multiselect", "radio"):

            options = field.get("options")

            if not isinstance(options, list) or not options:
                raise ValueError(
                    f"Options are required for {field_id}"
                )

            for option in options:
                validate_text(option, "Option")

            normalized = [
                option.strip().casefold()
                for option in options
            ]

            if len(normalized) != len(set(normalized)):
                raise ValueError(
                    f"Duplicate options in {field_id}"
                )


# ============================================
# RECRUITMENT TIMELINE VALIDATION
# ============================================

def validate_recruitment_timeline(rounds):

    if not isinstance(rounds, list):
        raise ValueError("Recruitment timeline must be a list")

    previous_id = 0
    last_day = None
    last_time = None

    for recruitment_round in rounds:

        if not isinstance(recruitment_round, dict):
            raise ValueError("Invalid recruitment round")

        round_id = recruitment_round.get("round_id")
        name = recruitment_round.get("name")

        validate_integer(
            round_id,
            "Round ID",
            minimum=1,
            maximum=2147483647
        )

        validate_text(name, "Round name")

        if round_id <= previous_id:
            raise ValueError(f"Round IDs must increase in order: {round_id} follows {previous_id}")
        previous_id = round_id
        description = recruitment_round.get("description")
        if description is not None and not isinstance(description, str):
            raise ValueError(f"Description for round {round_id} must be text")

        round_date = recruitment_round.get("date")

        if round_date is not None:

            if not isinstance(round_date, str):
                raise ValueError(
                    f"Invalid date for round {round_id}"
                )

            # Date-only rounds can share a day. Compare explicit times in
            # campus time even if the submitted UTC offsets differ.
            try:
                day = parse_date(round_date)
                moment = None
                if day is None:
                    moment = parse_datetime(round_date)
                    if moment is None:
                        raise ValueError
                    zone = timezone.get_default_timezone()
                    if timezone.is_naive(moment):
                        moment = timezone.make_aware(moment, zone)
                    moment = timezone.localtime(moment, zone)
                    day = moment.date()
            except (ValueError, TypeError, OverflowError) as exc:
                raise ValueError(f"Invalid date for round {round_id}") from exc
            if ((last_day is not None and day < last_day) or
                    (moment is not None and last_time is not None and moment <= last_time)):
                raise ValueError(f"Round {round_id} must follow earlier rounds chronologically")
            last_day = day
            if moment is not None:
                last_time = moment


# ============================================
# COMBINED JOB VALIDATION
# ============================================

def validate_job_configuration(
    eligibility_criteria,
    application_fields,
    recruitment_timeline,
    ctc,
    job_status,
    validate_timeline=True,
):

    validate_eligibility_criteria(eligibility_criteria)

    validate_application_fields(application_fields)

    if validate_timeline:
        validate_recruitment_timeline(recruitment_timeline)

    placement_rule = eligibility_criteria.get(
        "placement_rule", {}
    )

    if (
        job_status == "PUBLISHED"
        and placement_rule.get("type") in {
            "PACKAGE_MULTIPLIER",
            "PACKAGE_INCREMENT",
            "MINIMUM_PACKAGE"
        }
        and (ctc is None or ctc <= 0)
    ):
        raise ValueError(
            "A positive CTC is required for package-based eligibility"
        )

from rest_framework.exceptions import NotFound


def get_job_applicants(
    job_id,
    reg_no=None,
    round_id=None,
    status=None
):

    job = JobPostings.objects.filter(
        job_id=job_id
    ).first()

    if not job:
        raise NotFound("Job not found")

    queryset = (
        JobApplications.objects
        .filter(job_id=job_id)
        .select_related("reg_no")
    )

    if reg_no is not None:
        queryset = queryset.filter(reg_no_id=reg_no)

    if round_id is not None:

        try:
            round_id = int(round_id)
        except (ValueError, TypeError):
            raise ValidationError("Invalid round ID")

        valid_rounds = {
            item["round_id"]
            for item in (job.recruitment_timeline or [])
        }

        if round_id not in valid_rounds:
            raise ValidationError("Round does not exist")

        queryset = queryset.filter(
            current_round=round_id
        )

    if status is not None:

        status = status.upper()

        if status not in APPLICATION_STATUSES:
            raise ValidationError("Invalid application status")

        queryset = queryset.filter(status=status)

    applications = list(
        queryset.order_by("applied_at")
    )

    columns = [
        {"key": "application_id", "label": "Application ID"},
        {"key": "reg_no", "label": "Registration Number"},
        {"key": "name", "label": "Student Name"},
        {"key": "status", "label": "Status"},
        {"key": "current_round", "label": "Current Round"},
        {"key": "applied_at", "label": "Applied At"},
        {"key": "edit_allowed", "label": "Editing Allowed"}
    ]

    # Fetch original and additional application fields.

    fields = list(job.application_fields or [])

    for update in job.updates or []:
        fields.extend(update.get("fields", []))

    field_labels = {}

    for field in fields:
        field_labels[field["id"]] = field["label"]

    # Preserve historical answers even if a field
    # is no longer present in the form definition.

    for application in applications:

        for field_id in (application.answers or {}):
            field_labels.setdefault(field_id, field_id)

    for field_id, label in field_labels.items():

        columns.append({
            "key": f"answer_{field_id}",
            "label": label
        })

    # Map recruitment round IDs to names.

    rounds = {
        item["round_id"]: item["name"]
        for item in (job.recruitment_timeline or [])
    }

    rows = []

    for application in applications:

        row = {
            "application_id": application.application_id,
            "reg_no": application.reg_no_id,
            "name": application.reg_no.name,
            "status": application.status,
            "current_round": rounds.get(
                application.current_round
            ),
            "applied_at": application.applied_at,
            "edit_allowed": is_edit_allowed(job, application)
        }

        answers = application.answers or {}

        for field_id in field_labels:

            row[f"answer_{field_id}"] = answers.get(field_id)

        rows.append(row)

    return {
        "job_id": job.job_id,
        "company_name": job.company_name,
        "job_title": job.job_title,
        "total_applications": len(rows),
        "columns": columns,
        "rows": rows
    }



from django.utils.dateparse import parse_datetime


from database.models import JobPostings, JobApplications


@transaction.atomic
def manage_job(job_id, data):

    job = (
        JobPostings.objects
        .select_for_update()
        .filter(job_id=job_id)
        .first()
    )

    if not job:
        raise NotFound("Job not found")

    if not isinstance(data, dict) or not data:
        raise ValueError("Invalid request body")

    editable_fields = {
        "company_name",
        "job_title",
        "job_description",
        "ctc",
        "job_details",
        "eligibility_criteria",
        "application_fields",
        "recruitment_timeline",
        "opens_at",
        "closes_at",
        "edit_allowed",
        "edit_closes_at",
        "status"
    }

    unknown_fields = set(data) - editable_fields

    if unknown_fields:
        raise ValueError(
            f"Invalid fields: {', '.join(sorted(unknown_fields))}"
        )

    old_status = job.status
    if old_status == "COMPLETED":
        raise ValidationError("Completed jobs are read-only")
    # Capture old values to avoid sending notifications for no-op PATCHes.
    previous = {field: getattr(job, field) for field in editable_fields}
    previous_edit_open = is_edit_allowed(job)
    new_status = data.get("status", old_status)

    # ========================================
    # STATUS TRANSITIONS
    # ========================================

    allowed_transitions = {
        "DRAFT": ["DRAFT", "PUBLISHED"],
        "PUBLISHED": ["PUBLISHED", "CLOSED"],
        "CLOSED": ["CLOSED", "PUBLISHED", "COMPLETED"],
        "COMPLETED": ["COMPLETED"]
    }

    if not isinstance(new_status, str) or new_status not in allowed_transitions[old_status]:
        raise ValueError(
            f"Cannot change status from {old_status} to {new_status}"
        )

    # ========================================
    # BASIC JOB DETAILS
    # ========================================

    for field in ["company_name", "job_title"]:

        if field in data:

            value = data[field]

            if (
                not isinstance(value, str)
                or not value.strip()
                or len(value.strip()) > 255
            ):
                raise ValueError(f"Invalid {field}")

            setattr(job, field, value.strip())

    if "job_description" in data:

        value = data["job_description"]

        if value is not None and not isinstance(value, str):
            raise ValueError("Invalid job description")

        job.job_description = value

    # ========================================
    # CTC
    # ========================================

    if "ctc" in data:

        if data["ctc"] is None:
            job.ctc = None

        else:

            try:

                ctc = Decimal(str(data["ctc"]))

                if (
                    not ctc.is_finite()
                    or ctc < 0
                    or ctc >= Decimal("10000000000")
                    or ctc != ctc.quantize(Decimal("0.01"))
                ):
                    raise ValueError("Invalid CTC")

                job.ctc = ctc

            except (InvalidOperation, TypeError):
                raise ValueError("Invalid CTC")

    # ========================================
    # DYNAMIC JSON FIELDS
    # ========================================

    json_fields = {
        "job_details": dict,
        "eligibility_criteria": dict,
        "application_fields": list,
        "recruitment_timeline": list
    }

    for field, expected_type in json_fields.items():

        if field not in data:
            continue

        value = data[field]

        if not isinstance(value, expected_type):
            raise ValueError(f"Invalid format for {field}")

        if field == "eligibility_criteria":
            value = normalize_school_cutoffs(value)

        # Published application forms cannot be
        # modified directly. Use JobUpdates instead.

        if (
            field == "application_fields"
            and old_status != "DRAFT"
            and value != job.application_fields
        ):
            raise ValueError(
                "Use additional information requests "
                "to modify published application forms"
            )

        if field == "recruitment_timeline" and value != job.recruitment_timeline:

            validate_recruitment_timeline(value)

            old_order = [item["round_id"] for item in job.recruitment_timeline or []]
            new_order = [item["round_id"] for item in value]
            if old_order == new_order:
                # Timing, instructions and names may change without changing progression.
                job.recruitment_timeline = value
                continue
            new_round_ids = set(new_order)

            used_round_ids = set()

            applications = (
                JobApplications.objects
                .filter(job_id=job_id)
                .values("current_round", "status_history", "status")
            )

            for application in applications:
                if application["status"] in ("SELECTED", "PLACED", "OFFER_DECLINED"):
                    raise ValueError("Cannot change the round sequence after final selection")

                if application["current_round"] is not None:
                    used_round_ids.add(
                        application["current_round"]
                    )

                for history in application["status_history"] or []:

                    round_id = history.get("round_id")

                    if round_id is not None:
                        used_round_ids.add(round_id)

            if used_round_ids - new_round_ids:
                raise ValueError(
                    "Recruitment rounds already used "
                    "by applicants cannot be removed"
                )
            if used_round_ids:
                last_used = max(used_round_ids)
                previous_ids = [rid for rid in old_order if rid <= last_used]
                if previous_ids != [rid for rid in new_order if rid <= last_used]:
                    raise ValueError("Cannot insert rounds before a round already reached")

        setattr(job, field, value)

    # ========================================
    # APPLICATION DATES
    # ========================================

    previous_closes_at = job.closes_at

    for field in ["opens_at", "closes_at"]:

        if field not in data:
            continue

        value = data[field]

        if value is None:

            setattr(job, field, None)
            continue

        try:

            parsed = parse_datetime(value)

            if parsed is None:
                raise ValueError

            if timezone.is_naive(parsed):
                parsed = timezone.make_aware(parsed)

        except (ValueError, TypeError):
            raise ValueError(f"Invalid {field}")

        setattr(job, field, parsed)

    if job.opens_at and job.closes_at:

        if job.closes_at <= job.opens_at:
            raise ValueError(
                "Closing date must be after opening date"
            )

    # ========================================
    # PUBLISH AND REOPEN VALIDATION
    # ========================================

    if new_status == "PUBLISHED":

        if not job.opens_at or not job.closes_at:
            raise ValueError("Application dates are required")

        if (
            old_status != "PUBLISHED"
            or "closes_at" in data
            or "opens_at" in data
        ):

            if job.closes_at <= timezone.now():
                raise ValueError(
                    "Application deadline must be in the future"
                )

    if old_status == "CLOSED" and new_status == "PUBLISHED":

        if "closes_at" not in data:
            raise ValueError(
                "Provide a new deadline to reopen the job"
            )

        if (
            previous_closes_at
            and job.closes_at <= previous_closes_at
        ):
            raise ValueError(
                "New deadline must extend the previous deadline"
            )

    # ========================================
    # VALIDATE COMPLETE JOB CONFIGURATION
    # ========================================

    validate_job_configuration(
        eligibility_criteria=job.eligibility_criteria,
        application_fields=job.application_fields,
        recruitment_timeline=job.recruitment_timeline,
        ctc=job.ctc,
        job_status=new_status,
        # Changed timelines were validated above. Legacy drives can still close.
        validate_timeline=old_status == "DRAFT" and new_status == "PUBLISHED",
    )

    if 'edit_allowed' in data:
        if type(data['edit_allowed']) is not bool:
            raise ValidationError('edit_allowed must be a boolean')
        job.edit_allowed = data['edit_allowed']
    if 'edit_closes_at' in data:
        job.edit_closes_at = _edit_deadline(data['edit_closes_at']) or job.closes_at
    elif job.edit_closes_at is None:
        job.edit_closes_at = job.closes_at
    elif 'closes_at' in data and job.edit_closes_at == previous_closes_at:
        job.edit_closes_at = job.closes_at
    # Placements reference the job for historical display. Freeze those fields at first offer.
    if any(previous[key] != getattr(job, key) for key in (
        "company_name", "job_title", "ctc", "job_details"
    )) and StudentPlacements.objects.filter(job_id=job_id).exists():
        raise ValidationError("Company, title, advertised CTC and job details are locked after placement")
    if new_status == 'COMPLETED':
        if JobApplications.objects.filter(
            job_id=job_id, status__in=["APPLIED", "SHORTLISTED", "SELECTED"]
        ).exists():
            raise ValidationError("Resolve all applications and selected offers before completion")
        required_ids = {update["update_id"] for update in job.updates or []
                        if any(field.get("required") for field in update["fields"])}
        if required_ids:
            completed = JobApplications.objects.filter(
                job_id=job_id, status="PLACED"
            ).values_list("completed_updates", flat=True)
            if any(not required_ids.issubset(ids or []) for ids in completed.iterator()):
                raise ValidationError("Placed students still have required application updates pending")
        if data.get('edit_allowed') is True:
            raise ValidationError('Completed jobs cannot enable editing')
        job.edit_allowed = False
    _validate_edit_config(job.edit_allowed, job.edit_closes_at, new_status,
                          check_future=(data.get('edit_allowed') is True or 'edit_closes_at' in data or old_status == 'DRAFT' and new_status == 'PUBLISHED'))
    job.status = new_status
    job.updated_at = timezone.now()

    job.save()

    _notify_job_changes(job, previous, previous_edit_open)

    return job


# ============================================
# DELETE DRAFT JOB
# ============================================

@transaction.atomic
def delete_job(job_id):

    job = (
        JobPostings.objects
        .select_for_update()
        .filter(job_id=job_id)
        .first()
    )

    if not job:
        raise NotFound("Job not found")

    if job.status != "DRAFT":
        raise ValueError("Only draft jobs can be deleted")

    if JobApplications.objects.filter(job_id=job_id).exists():
        raise ValueError("Jobs containing applications cannot be deleted")

    job.delete()



from rest_framework.exceptions import NotFound, ValidationError



def progression_errors(job, applications, *, lock):
    # Serialize decisions across different jobs for the same student, in stable order.
    students = Students.objects.filter(
        reg_no__in=[app.reg_no_id for app in applications], is_active=True
    ).order_by("reg_no")
    if lock:
        students = students.select_for_update()
    active = list(students.values_list("reg_no", flat=True))
    eligibility = batch_eligibility(active, job)
    rounds = job.recruitment_timeline or []
    final_round = rounds[-1]["round_id"] if rounds else None
    problems = {}
    for app in applications:
        if app.reg_no_id not in eligibility:
            problems[app.reg_no_id] = ["Inactive student"]
            continue
        reasons = eligibility[app.reg_no_id]["reasons"]
        if app.status == "SELECTED" and app.current_round != final_round:
            reasons.append("Selection does not match the final recruitment round")
        if any(field.get("required") for update in get_pending_updates(app, job)
               for field in update["fields"]):
            reasons.append("Required application update is pending")
        if reasons:
            problems[app.reg_no_id] = reasons
    return problems


def _validate_progression(job, applications):
    problems = progression_errors(job, applications, lock=True)
    if problems:
        raise ValidationError({"ineligible": problems})


def recruitment_transition(job, status, round_id):
    """Return the required status, current round and resulting round."""
    ids = [item["round_id"] for item in job.recruitment_timeline or []]
    if status == "SHORTLISTED":
        if round_id not in ids:
            raise ValidationError("Round does not exist")
        index = ids.index(round_id)
        source = ids[index - 1] if index else None
        target = round_id
    elif status == "REJECTED":
        if round_id is not None and round_id not in ids:
            raise ValidationError("Round does not exist")
        source = target = round_id
    elif status == "SELECTED":
        source = target = ids[-1] if ids else None
        if round_id is not None and round_id != source:
            raise ValidationError("Final selection must occur after the last round")
    else:
        raise ValidationError("Invalid application status")
    return ("SHORTLISTED" if source is not None else "APPLIED", source, target)


@transaction.atomic
def _update_recruitment_stage(job_id, data, tpo_id):

    if not isinstance(data, dict):
        raise ValidationError("Invalid request body")

    reg_nos = data.get("reg_nos")
    new_status = data.get("status")
    round_id = data.get("round_id")
    reject_remaining = data.get("reject_remaining", False)

    # ============================================
    # REQUEST VALIDATION
    # ============================================

    if not isinstance(reg_nos, list) or not reg_nos:
        raise ValidationError("Registration numbers are required")

    for reg_no in reg_nos:

        if (
            not isinstance(reg_no, str)
            or len(reg_no) != 10
            or not reg_no.isascii()
            or not reg_no.isdigit()
        ):
            raise ValidationError(
                f"Invalid registration number: {reg_no}"
            )

    reg_nos = set(reg_nos)

    if new_status not in (
        "SHORTLISTED",
        "REJECTED",
        "SELECTED"
    ):
        raise ValidationError("Invalid application status")

    if type(reject_remaining) is not bool:
        raise ValidationError(
            "reject_remaining must be a boolean"
        )

    if round_id is not None and type(round_id) is not int:
        raise ValidationError("Invalid round ID")

    if new_status == "REJECTED" and reject_remaining:
        raise ValidationError(
            "reject_remaining cannot be used with REJECTED"
        )

    # ============================================
    # FETCH JOB
    # ============================================

    job = (
        JobPostings.objects
        .select_for_update()
        .filter(job_id=job_id)
        .first()
    )

    if not job:
        raise NotFound("Job not found")

    if job.status not in ("PUBLISHED", "CLOSED"):
        raise ValidationError(
            "Recruitment results cannot be updated "
            "for this job"
        )

    # ============================================
    source_status, source_round, target_round = recruitment_transition(job, new_status, round_id)
    round_names = {item["round_id"]: item["name"] for item in job.recruitment_timeline or []}

    # FETCH CANDIDATES FROM RELEVANT STAGE
    # ============================================

    candidates = list(
        JobApplications.objects
        .select_for_update()
        .filter(
            job_id=job_id,
            status=source_status,
            current_round=source_round
        )
    )

    candidate_map = {
        application.reg_no_id: application
        for application in candidates
    }

    # ============================================
    # VALIDATE ALL REGISTRATION NUMBERS
    # ============================================

    invalid_students = reg_nos - set(candidate_map)

    if invalid_students:

        raise ValidationError({
            "message": (
                "Some students do not belong to "
                "the required recruitment stage"
            ),
            "invalid_reg_nos": sorted(invalid_students)
        })

    # ============================================
    # UPDATE STATUS AND HISTORY
    # ============================================

    if new_status in ("SHORTLISTED", "SELECTED"):
        _validate_progression(job, [candidate_map[reg] for reg in sorted(reg_nos)])

    now = timezone.now()

    updated_applications = []

    updated_students = []
    rejected_students = []

    def change_status(application, status, round_id):

        application.status = status
        application.current_round = round_id
        application.updated_at = now

        history = list(
            application.status_history or []
        )

        history.append({
            "status": status,
            "round_id": round_id,
            "timestamp": now.isoformat(),
            "performed_by": tpo_id,
            "performed_by_role": "tpo"
        })

        application.status_history = history

        updated_applications.append(application)

    # ============================================
    # UPDATE SELECTED STUDENTS
    # ============================================

    for reg_no in sorted(reg_nos):

        application = candidate_map[reg_no]

        change_status(
            application,
            new_status,
            target_round
        )

        updated_students.append(reg_no)

    # ============================================
    # OPTIONALLY REJECT REMAINING STUDENTS
    # ============================================

    if reject_remaining:

        for application in candidates:

            if application.reg_no_id in reg_nos:
                continue

            change_status(
                application,
                "REJECTED",
                source_round
            )

            rejected_students.append(
                application.reg_no_id
            )

    # ============================================
    # BULK DATABASE UPDATE
    # ============================================

    JobApplications.objects.bulk_update(
        updated_applications,
        [
            "status",
            "current_round",
            "status_history",
            "updated_at"
        ],
        batch_size=500
    )

    # Distinct result notifications, limited to the affected registration numbers.
    if new_status == "SHORTLISTED":
        result_title = "Application shortlisted"
        result_message = f"You have been shortlisted for {round_names[target_round]}."
    elif new_status == "SELECTED":
        result_title = "Final selection"
        result_message = "Congratulations! You have been selected. Placement confirmation is pending."
    else:
        result_title = "Application rejected"
        result_message = "Your application was not selected for further progression."

    _notify_students(job, result_title, result_message, updated_students)
    _notify_students(
        job, "Application rejected",
        "Your application was not selected for further progression.",
        rejected_students
    )

    return {
        "message": "Recruitment results published successfully",
        "job_id": job_id,
        "status": new_status,
        "round_id": target_round,
        "round_name": round_names.get(target_round),
        "updated_count": len(updated_students),
        "rejected_remaining_count": len(rejected_students),
        "updated_students": updated_students,
        "rejected_students": rejected_students
    }



# Remaining Phase 1 operations

def get_job_details(job_id):
    job = JobPostings.objects.filter(pk=job_id).first()
    if job is None:
        raise NotFound('Job not found')
    result = {field.attname: getattr(job, field.attname) for field in job._meta.concrete_fields}
    result['edit_window_open'] = is_edit_allowed(job)
    return result


def _locked_job(job_id):
    job = JobPostings.objects.select_for_update().filter(pk=job_id).first()
    if job is None:
        raise NotFound('Job not found')
    if job.status not in ('PUBLISHED', 'CLOSED'):
        raise ValidationError('Job must be published or closed')
    return job


def _registration_numbers(values):
    if not isinstance(values, list) or not values:
        raise ValidationError('reg_nos must be a non-empty list')
    if any(not isinstance(v, str) or not re.fullmatch(r'[0-9]{10}', v) for v in values):
        raise ValidationError('Invalid registration number')
    if len(set(values)) != len(values):
        raise ValidationError('Duplicate registration numbers')
    return values


def _locked_applications(job_id, reg_nos, statuses):
    apps = list(JobApplications.objects.select_for_update().filter(
        job_id=job_id, reg_no_id__in=reg_nos, status__in=statuses
    ).order_by('application_id'))
    missing = set(reg_nos) - {a.reg_no_id for a in apps}
    if missing:
        raise ValidationError({'invalid_reg_nos': sorted(missing),
                               'message': 'Application missing or ineligible for this operation'})
    return apps


def _record_status(app, new_status, tpo_id, now):
    app.status = new_status
    app.updated_at = now
    app.status_history = [*(app.status_history or []), {
        'status': new_status, 'round_id': app.current_round,
        'timestamp': now.isoformat(), 'performed_by': tpo_id,
        'performed_by_role': 'tpo'
    }]


@transaction.atomic
def update_job_applicants(job_id, data, tpo_id):
    if not isinstance(data, dict):
        raise ValidationError('Invalid request body')
    if 'edit_allowed' in data:
        raise ValidationError('Configure editing through ManageJob instead')
    if data.get('status') != 'OFFER_DECLINED':
        return _update_recruitment_stage(job_id, data, tpo_id)
    if set(data) != {'reg_nos', 'status'}:
        raise ValidationError('Provide only reg_nos and status')
    job = _locked_job(job_id)
    reg_nos = _registration_numbers(data.get('reg_nos'))
    apps = _locked_applications(job_id, reg_nos, ['SELECTED'])
    now = timezone.now()
    for app in apps:
        _record_status(app, 'OFFER_DECLINED', tpo_id, now)
    JobApplications.objects.bulk_update(apps, ['status', 'status_history', 'updated_at'])
    _notify_students(
        job, "Offer declined",
        "TPO has recorded your offer as declined.",
        reg_nos
    )
    return {'job_id': job_id, 'updated_count': len(apps), 'updated_students': reg_nos}


@transaction.atomic
def create_job_update(job_id, data):
    job = _locked_job(job_id)
    if not isinstance(data, dict) or set(data) != {'fields'}:
        raise ValidationError('Provide fields only')
    fields = data['fields']
    if not isinstance(fields, list) or not fields:
        raise ValidationError('fields must be a non-empty list')
    updates = list(job.updates or [])
    all_fields = list(job.application_fields or [])
    for update in updates:
        all_fields.extend(update['fields'])
    validate_application_fields(all_fields + fields)
    update = {'update_id': max((u['update_id'] for u in updates), default=0) + 1,
              'created_at': timezone.now().isoformat(), 'fields': fields}
    job.updates = updates + [update]
    job.updated_at = timezone.now()
    job.save(update_fields=['updates', 'updated_at'])

    _notify_students(
        job, "Additional information required",
        "New application fields have been requested. Open your application to review the request.",
        _job_recipient_numbers(job.job_id, UPDATE_RECIPIENT_STATUSES)
    )
    return update


def _placement_amount(value, field):
    if value is None:
        return None
    try:
        if isinstance(value, bool):
            raise ValueError
        amount = Decimal(str(value))
        if not amount.is_finite() or not 0 <= amount < Decimal('10000000000') or amount != amount.quantize(Decimal('0.01')):
            raise ValueError
        return amount
    except (ValueError, TypeError, InvalidOperation):
        raise ValidationError(f'Invalid {field}')


def placement_values(job, row):
    if set(row) - {'reg_no', 'ctc', 'stipend', 'placement_details'}:
        raise ValidationError('Unknown placement fields')
    ctc = _placement_amount(row.get('ctc', job.ctc), 'ctc')
    stipend = _placement_amount(row.get('stipend'), 'stipend')
    details = row.get('placement_details', {})
    if not isinstance(details, dict):
        raise ValidationError('placement_details must be an object')
    unpaid = details.get("unpaid", False)
    if type(unpaid) is not bool:
        raise ValidationError("placement_details.unpaid must be a boolean")
    job_type = str((job.job_details or {}).get("job_type", "")).strip().lower()
    if unpaid:
        if job_type != "internship" or ctc or stipend:
            raise ValidationError("Only internships with no compensation can be marked unpaid")
    elif job_type == "internship" and not stipend:
        raise ValidationError("Provide a positive internship stipend or explicitly mark it unpaid")
    elif job_type in {"full_time", "full-time", "full time", "fte"} and not ctc:
        raise ValidationError("Full-time placements require a positive CTC")
    elif not ctc and not stipend:
        raise ValidationError("Provide a positive CTC or stipend")
    return {"reg_no": row["reg_no"], "ctc": ctc, "stipend": stipend, "placement_details": details}


@transaction.atomic
def confirm_placements(job_id, data, tpo_id):
    job = _locked_job(job_id)
    if not isinstance(data, dict) or set(data) != {'placements'}:
        raise ValidationError('Provide placements list')
    rows = data['placements']
    if not isinstance(rows, list) or not rows or any(not isinstance(r, dict) for r in rows):
        raise ValidationError('Invalid placements list')
    reg_nos = _registration_numbers([r.get('reg_no') for r in rows])
    apps = _locked_applications(job_id, reg_nos, ['SELECTED'])
    _validate_progression(job, apps)
    if StudentPlacements.objects.filter(job_id=job_id, reg_no__in=reg_nos).exists():
        raise ValidationError('Placement already exists')
    now = timezone.now()
    records = [
        StudentPlacements(job_id=job_id, placed_at=now, updated_at=now, **placement_values(job, row))
        for row in rows
    ]
    StudentPlacements.objects.bulk_create(records)
    for app in apps:
        _record_status(app, 'PLACED', tpo_id, now)
    JobApplications.objects.bulk_update(apps, ['status', 'status_history', 'updated_at'])
    _notify_students(
        job, "Placement confirmed",
        "Congratulations! Your placement has been confirmed. View your placement record for the final package.",
        reg_nos
    )
    return {'job_id': job_id, 'confirmed_count': len(records), 'confirmed_students': reg_nos}


def get_placement_results(job_id):
    get_job_details(job_id)
    rows = list(StudentPlacements.objects.filter(job_id=job_id).order_by('reg_no').values())
    names = dict(JobApplications.objects.filter(job_id=job_id, reg_no_id__in=[r['reg_no'] for r in rows]).values_list('reg_no_id', 'reg_no__name'))
    for row in rows:
        row['name'] = names.get(row['reg_no'])
    return {'job_id': job_id, 'total_placements': len(rows), 'rows': rows}


def get_all_jobs():
    counts = dict(JobApplications.objects.values('job_id').annotate(total=Count('application_id')).values_list('job_id', 'total'))
    jobs = list(JobPostings.objects.select_related('created_by').order_by('-created_at', '-job_id'))
    rows = [{'job_id': job.job_id, 'job_title': job.job_title,
             'company_name': job.company_name, 'created_by': job.created_by.name,
             'status': job.status, 'created_at': job.created_at,
             'total_applications': counts.get(job.job_id, 0),
             'edit_allowed': job.edit_allowed, 'edit_closes_at': job.edit_closes_at,
             'edit_window_open': is_edit_allowed(job)} for job in jobs]
    return {'total_jobs': len(rows), 'jobs': rows}

# ============================================
# PHASE 6 — NOTIFICATION TRIGGERS / ANNOUNCEMENTS
# ============================================

# These are the same application statuses covered by the existing edit
# and pending-update workflows. Recipient matching is intentionally deferred.
UPDATE_RECIPIENT_STATUSES = ("APPLIED", "SHORTLISTED", "SELECTED", "PLACED")


def _job_recipient_numbers(job_id, statuses):
    return list(JobApplications.objects.filter(
        job_id=job_id, status__in=statuses
    ).order_by("reg_no_id").values_list("reg_no_id", flat=True))


def _notify_job(job, title, message, recipients):
    # Keep the table simple: identify the job in the message without adding
    # new columns or defining a recipient-matching scheme.
    return send_notification(
        title=title,
        message=f"{job.company_name} — {job.job_title} (Job ID: {job.job_id}). {message}",
        recipients=recipients,
        type="NOTIFICATION",
    )


def _notify_students(job, title, message, reg_nos):
    recipients = sorted(set(reg_nos))
    if not recipients:
        return None
    return _notify_job(job, title, message, {"reg_nos": recipients})


def _notify_job_changes(job, previous, previous_edit_open):
    old_status = previous["status"]
    if job.status == "DRAFT":
        return

    # Publication, reopening and closure affect the public job listing.
    # Use the agreed public audience marker; resolve its semantics later.
    if old_status == "DRAFT" and job.status == "PUBLISHED":
        _notify_job(job, "New job opportunity",
                    "A new job has been published. Check the posting and eligibility requirements.",
                    {"all": True})
        return

    if old_status != job.status:
        if job.status == "PUBLISHED":
            _notify_job(job, "Applications reopened",
                        f"Applications have reopened. New deadline: {job.closes_at.isoformat()}.",
                        {"all": True})
        elif job.status == "CLOSED":
            _notify_job(job, "Applications closed",
                        "New applications are no longer accepted.", {"all": True})
        elif job.status == "COMPLETED":
            _notify_students(
                job, "Recruitment completed",
                "Recruitment has been completed. Check your application status.",
                _job_recipient_numbers(job.job_id, UPDATE_RECIPIENT_STATUSES + ("REJECTED", "OFFER_DECLINED"))
            )

    # Public changes affect potential applicants as well as existing ones.
    # Separate the schedule and edit-window events because their audiences
    # are narrower and must not be broadcast as personal invitations.
    public_fields = (
        ("company_name", "company name"),
        ("job_title", "job title"),
        ("job_description", "job description"),
        ("ctc", "advertised CTC"),
        ("job_details", "job details"),
        ("eligibility_criteria", "eligibility criteria"),
        ("opens_at", "application opening time"),
        ("closes_at", "application deadline"),
    )
    changes = [label for field, label in public_fields
               if previous[field] != getattr(job, field)]
    if changes:
        message = "Updated: " + ", ".join(changes) + ". Check the latest job details."
        if previous["closes_at"] != job.closes_at and job.closes_at:
            message += f" Application deadline: {job.closes_at.isoformat()}."
        title = "Job details updated"
        if (previous["closes_at"] and job.closes_at
                and job.closes_at > previous["closes_at"]):
            title = "Application deadline extended"
        if job.status == "PUBLISHED":
            _notify_job(job, title, message, {"all": True})
        else:
            _notify_students(job, title, message,
                             _job_recipient_numbers(job.job_id, UPDATE_RECIPIENT_STATUSES))

    if previous["recruitment_timeline"] != job.recruitment_timeline:
        _notify_students(
            job, "Recruitment schedule updated",
            "The recruitment rounds or schedule have changed. Check the latest timeline.",
            _job_recipient_numbers(job.job_id, UPDATE_RECIPIENT_STATUSES)
        )

    edit_open = is_edit_allowed(job)
    edit_deadline_changed = previous["edit_closes_at"] != job.edit_closes_at
    if edit_open and (not previous_edit_open or edit_deadline_changed):
        _notify_students(
            job, "Application editing enabled" if not previous_edit_open else "Application editing deadline updated",
            f"You may modify your application until {job.edit_closes_at.isoformat()}.",
            _job_recipient_numbers(job.job_id, EDITABLE_STATUSES)
        )
    elif previous_edit_open and not edit_open:
        _notify_students(
            job, "Application editing closed",
            "Application editing is no longer available.",
            _job_recipient_numbers(job.job_id, EDITABLE_STATUSES)
        )


@transaction.atomic
def create_announcement(data):
    if not isinstance(data, dict) or set(data) != {"title", "message", "recipients"}:
        raise ValidationError({"message": "Provide title, message and recipients only"})

    announcement = send_notification(
        title=data["title"],
        message=data["message"],
        recipients=validate_audience(data["recipients"]),
        type="ANNOUNCEMENT",
    )

    return {
        "notification_id": announcement.notification_id,
        "type": announcement.type,
        "title": announcement.title,
        "message": announcement.message,
        "recipients": announcement.recipients,
        "created_at": announcement.created_at,
    }



from collections import defaultdict
from utils.placement_stats import calculate_package_statistics, get_highest_packages
from django.db.models import F


def calculate_report_statistics(total_students, placements, placed_students=None):
    matching = len({row["reg_no"] for row in placements})
    if placed_students is None:
        placed_students = matching
    highest = get_highest_packages((row["reg_no"], row["ctc"]) for row in placements)
    return {
        "total_students": total_students,
        "placed_students": placed_students,
        "unplaced_students": total_students - placed_students,
        "students_with_matching_offers": matching,
        "total_placements": len(placements),
        "placement_percentage": round(
            placed_students / total_students * 100, 2
        ) if total_students else 0,
        **calculate_package_statistics(highest.values()),
        "offer_packages": calculate_package_statistics(row["ctc"] for row in placements),
    }


def generate_report(data):

    if not isinstance(data, dict):
        raise ValidationError("Invalid request body")

    if set(data) - {"filters", "columns", "group_by", "report_type"}:
        raise ValidationError("Unknown report parameters")

    filters = data.get("filters", {})
    columns = data.get("columns")
    group_by = data.get("group_by")
    report_type = data.get("report_type", "student")
    if report_type not in ("student", "company"):
        raise ValidationError("Choose student or company for report_type")
    company_report = report_type == "company"

    if not isinstance(filters, dict):
        raise ValidationError("filters must be an object")

    filters = filters.copy()
    if company_report:
        if group_by not in (None, "company_name"):
            raise ValidationError("Company reports group by company_name")
        if filters.get("placement_status") == "UNPLACED":
            raise ValidationError("Unplaced students have no confirmed company")
        group_by = "company_name"
    for single, plural in (("batch", "batches"), ("batch_year", "batches"),
                           ("graduation_year", "graduation_years")):
        if single in filters:
            if plural in filters:
                raise ValidationError(f"Conflicting filters for {plural}")
            filters[plural] = [filters.pop(single)]

    allowed_filters = {
        "batches",
        "graduation_years",
        "degree_ids",
        "program_ids",
        "companies",
        "job_ids",
        "job_types",
        "placement_status",
        "min_ctc",
        "max_ctc",
        "date_from",
        "date_to"
    }

    if set(filters) - allowed_filters:
        raise ValidationError("Invalid report filters")

    # ==========================================
    # STUDENT COHORT
    # ==========================================

    students = Students.objects.filter(is_active=True)

    student_filters = {
        "batches": "studentacademics__admission_year__in",
        "graduation_years": "studentacademics__graduation_year__in",
        "degree_ids": "studentacademics__program__degree_id__in",
        "program_ids": "studentacademics__program_id__in"
    }

    for field, lookup in student_filters.items():

        if field in filters:

            values = filters[field]

            if not isinstance(values, list) or not all(
                type(value) is int and value > 0
                for value in values
            ):
                raise ValidationError(f"Invalid {field}")

            if values:
                students = students.filter(**{lookup: values})

    student_rows = list(
        students.order_by("reg_no").values(
            "reg_no",
            "name",
            "email",

            batch=F("studentacademics__admission_year"),
            graduation_year=F("studentacademics__graduation_year"),

            degree_id=F("studentacademics__program__degree_id"),
            degree=F(
                "studentacademics__program__degree__degree_name"
            ),

            program_id=F("studentacademics__program_id"),
            program=F("studentacademics__program__course_name"),
            specialization=F(
                "studentacademics__program__specialization"
            ),

            cgpa=F("studentacademics__cgpa"),
            active_backlogs=F("studentacademics__active_backlogs"),
            total_backlogs=F("studentacademics__total_backlogs")
        )
    )

    student_map = {
        student["reg_no"]: student
        for student in student_rows
    }

    # ==========================================
    # PLACEMENT FILTERS
    # ==========================================

    placements = StudentPlacements.objects.filter(
        reg_no__in=students.values("reg_no")
    )

    # A filter on an offer must not change a student's actual placement status.
    overall_offers = list(placements.values("reg_no", "ctc"))
    placed_ids = {offer["reg_no"] for offer in overall_offers}
    overall_summary = calculate_report_statistics(len(student_rows), overall_offers)
    placement_filters = {
        "companies": "job__company_name__in",
        "job_ids": "job_id__in",
        "job_types": "job__job_details__job_type__in"
    }

    for field, lookup in placement_filters.items():

        if field not in filters:
            continue

        values = filters[field]

        if not isinstance(values, list):
            raise ValidationError(f"Invalid {field}")

        if field == "job_ids":
            valid = all(
                type(value) is int and value > 0
                for value in values
            )
        else:
            valid = all(
                isinstance(value, str) and value.strip()
                for value in values
            )

        if not valid:
            raise ValidationError(f"Invalid {field}")

        if values and not company_report:
            placements = placements.filter(**{lookup: values})

    if company_report:
        company_jobs = company_scope(filters)
        placements = placements.filter(job_id__in=list(company_jobs))

    min_ctc = _placement_amount(
        filters.get("min_ctc"), "min_ctc"
    )

    max_ctc = _placement_amount(
        filters.get("max_ctc"), "max_ctc"
    )

    if min_ctc is not None and max_ctc is not None:
        if min_ctc > max_ctc:
            raise ValidationError("Invalid CTC range")

    if min_ctc is not None:
        placements = placements.filter(ctc__gte=min_ctc)

    if max_ctc is not None:
        placements = placements.filter(ctc__lte=max_ctc)

    dates = {}

    for field in ("date_from", "date_to"):

        if field not in filters:
            continue

        try:
            value = parse_date(filters[field])

            if value is None:
                raise ValueError

        except (TypeError, ValueError):
            raise ValidationError(f"Invalid {field}")

        dates[field] = value

    if "date_from" in dates and "date_to" in dates:
        if dates["date_from"] > dates["date_to"]:
            raise ValidationError("Invalid date range")

    if "date_from" in dates:
        placements = placements.filter(
            placed_at__date__gte=dates["date_from"]
        )

    if "date_to" in dates:
        placements = placements.filter(
            placed_at__date__lte=dates["date_to"]
        )

    placement_rows = list(
        placements.order_by("reg_no", "placement_id").values(
            "placement_id",
            "reg_no",
            "job_id",
            "ctc",
            "stipend",
            "placement_details",
            "placed_at",

            company_name=F("job__company_name"),
            job_title=F("job__job_title"),
            job_type=F("job__job_details__job_type")
        )
    )

    # job_type is taken from job_details["job_type"].
    # Missing job types remain null.

    placements_by_student = defaultdict(list)

    for placement in placement_rows:

        if company_report:
            placement["company_name"] = company_jobs[placement["job_id"]]
        if not isinstance(placement["job_type"], str):
            placement["job_type"] = None

        placements_by_student[
            placement["reg_no"]
        ].append(placement)

    # ==========================================
    # OVERALL STATISTICS
    # ==========================================

    placement_status = filters.get("placement_status", "ALL")
    if placement_status not in ("ALL", "PLACED", "UNPLACED"):
        raise ValidationError("Invalid placement_status")
    cohort_size = len(student_rows)
    if company_report:
        student_rows = [s for s in student_rows if s["reg_no"] in placements_by_student]
    elif placement_status == "UNPLACED":
        student_rows = [s for s in student_rows if s["reg_no"] not in placed_ids]
        placement_rows = []
    elif placement_status == "PLACED":
        student_rows = [s for s in student_rows if s["reg_no"] in placements_by_student]

    summary = calculate_report_statistics(
        cohort_size if company_report else len(student_rows), placement_rows,
        len(placed_ids) if placement_status == "ALL" and not company_report else None,
    )

    # ==========================================
    # GROUPED STATISTICS
    # ==========================================

    grouped_statistics = []

    if group_by is not None:

        if not isinstance(group_by, str) or group_by not in (
            STUDENT_GROUP_FIELDS | PLACEMENT_GROUP_FIELDS
        ):
            raise ValidationError("Invalid group_by field")

        grouped_placements = defaultdict(list)
        grouped_students = defaultdict(int)
        grouped_placed = defaultdict(int)

        if group_by in STUDENT_GROUP_FIELDS:

            for student in student_rows:
                grouped_students[student[group_by]] += 1
                if student["reg_no"] in placed_ids:
                    grouped_placed[student[group_by]] += 1

            for placement in placement_rows:

                student = student_map[placement["reg_no"]]

                grouped_placements[
                    student[group_by]
                ].append(placement)

        else:

            if company_report:
                for company in sorted(set(company_jobs.values()), key=str.casefold):
                    grouped_students[company] = cohort_size

            for placement in placement_rows:

                group = placement[group_by]

                grouped_placements[group].append(placement)
                grouped_students.setdefault(group, len(student_rows))

        for group, total in grouped_students.items():

            grouped_statistics.append({
                group_by: group,
                **calculate_report_statistics(
                    total,
                    grouped_placements[group],
                    grouped_placed[group] if group_by in STUDENT_GROUP_FIELDS else None,
                )
            })

    # ==========================================
    # STUDENT-WISE REPORT
    # ==========================================

    empty_placement = dict.fromkeys(PLACEMENT_FIELDS)

    if columns is not None:

        if not isinstance(columns, list) or not all(
            isinstance(column, str)
            and column in REPORT_COLUMNS
            for column in columns
        ):
            raise ValidationError("Invalid report columns")

    rows = []

    for student in student_rows:

        student_placements = placements_by_student.get(
            student["reg_no"], []
        )

        status = "PLACED" if student["reg_no"] in placed_ids else "UNPLACED"
        if status == "PLACED" and not student_placements:
            continue

        if student_placements:

            for placement in student_placements:

                rows.append({
                    **student,
                    **placement,
                    "placement_status": status
                })

        else:

            rows.append({
                **student,
                **empty_placement,
                "placement_status": status
            })

    filtered_summary = calculate_report_statistics(
        len({row["reg_no"] for row in rows}),
        [row for row in rows if row["placement_id"] is not None],
    )
    if columns is not None:

        rows = [
            {
                column: row.get(column)
                for column in columns
            }
            for row in rows
        ]

    return {
        "generated_at": timezone.now(),
        "filters": filters,
        "group_by": group_by,
        "summary": summary,
        "overall_summary": overall_summary,
        "filtered_summary": filtered_summary,
        "grouped_statistics": grouped_statistics,
        "total_rows": len(rows),
        "rows": rows
    }
