from django.utils import timezone
import re
from decimal import Decimal, InvalidOperation
from django.utils.dateparse import parse_date, parse_datetime
from database.models import Degrees, Programs, JobPostings, JobApplications
from rest_framework.exceptions import ValidationError


def create_job_posting(data, tpo):

    validate_job_configuration(
    eligibility_criteria=validated_fields["eligibility_criteria"],
    application_fields=validated_fields["application_fields"],
    recruitment_timeline=validated_fields["recruitment_timeline"],
    ctc=ctc,
    job_status=job_status
)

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

    now = timezone.now()

    return JobPostings.objects.create(
        company_name=company_name.strip(),
        job_title=job_title.strip(),
        job_description=data.get("job_description"),
        ctc=ctc,
        **validated_fields,
        updates=[],
        opens_at=opens_at,
        closes_at=closes_at,
        status=job_status,
        created_by=tpo,
        created_at=now,
        updated_at=now
    )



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

def validate_eligibility_criteria(criteria):

    if not isinstance(criteria, dict):
        raise ValueError("Eligibility criteria must be an object")

    allowed_fields = {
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

    round_ids = set()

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

        if round_id in round_ids:
            raise ValueError(f"Duplicate round ID: {round_id}")

        round_ids.add(round_id)

        round_date = recruitment_round.get("date")

        if round_date is not None:

            if not isinstance(round_date, str):
                raise ValueError(
                    f"Invalid date for round {round_id}"
                )

            try:
                parsed = (
                    parse_datetime(round_date)
                    or parse_date(round_date)
                )
            except (ValueError, TypeError):
                parsed = None

            if parsed is None:
                raise ValueError(
                    f"Invalid date for round {round_id}"
                )


# ============================================
# COMBINED JOB VALIDATION
# ============================================

def validate_job_configuration(
    eligibility_criteria,
    application_fields,
    recruitment_timeline,
    ctc,
    job_status
):

    validate_eligibility_criteria(eligibility_criteria)

    validate_application_fields(application_fields)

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

    from database.models import JobPostings, JobApplications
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

        valid_statuses = {
            "APPLIED",
            "SHORTLISTED",
            "REJECTED",
            "WITHDRAWN",
            "SELECTED",
            "PLACED",
            "OFFER_DECLINED"
        }

        if status not in valid_statuses:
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
        {"key": "applied_at", "label": "Applied At"}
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
            "applied_at": application.applied_at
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


from decimal import Decimal, InvalidOperation

from django.db import transaction
from django.utils import timezone
from django.utils.dateparse import parse_datetime

from rest_framework.exceptions import NotFound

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
        "status"
    }

    unknown_fields = set(data) - editable_fields

    if unknown_fields:
        raise ValueError(
            f"Invalid fields: {', '.join(sorted(unknown_fields))}"
        )

    old_status = job.status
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

    if new_status not in allowed_transitions[old_status]:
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

        if field == "recruitment_timeline":

            validate_recruitment_timeline(value)

            new_round_ids = {
                item["round_id"]
                for item in value
            }

            used_round_ids = set()

            applications = (
                JobApplications.objects
                .filter(job_id=job_id)
                .values("current_round", "status_history")
            )

            for application in applications:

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
        job_status=new_status
    )

    job.status = new_status
    job.updated_at = timezone.now()

    job.save()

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


    from django.db import transaction
from django.utils import timezone

from rest_framework.exceptions import NotFound, ValidationError

from database.models import JobPostings, JobApplications


@transaction.atomic
def update_job_applicants(job_id, data, tpo_id):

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
    # FETCH DYNAMIC RECRUITMENT ROUNDS
    # ============================================

    timeline = job.recruitment_timeline or []

    round_ids = [
        item["round_id"]
        for item in timeline
    ]

    round_names = {
        item["round_id"]: item["name"]
        for item in timeline
    }

    source_round = None
    source_status = "APPLIED"
    target_round = None

    # ============================================
    # SHORTLIST FOR A ROUND
    # ============================================

    if new_status == "SHORTLISTED":

        if round_id not in round_ids:
            raise ValidationError("Round does not exist")

        round_index = round_ids.index(round_id)

        target_round = round_id

        # First round: shortlist from APPLIED.
        # Subsequent rounds: shortlist from previous round.

        if round_index > 0:

            source_round = round_ids[round_index - 1]
            source_status = "SHORTLISTED"

    # ============================================
    # REJECT STUDENTS
    # ============================================

    elif new_status == "REJECTED":

        if round_id is not None:

            if round_id not in round_ids:
                raise ValidationError("Round does not exist")

            source_round = round_id
            source_status = "SHORTLISTED"

        target_round = source_round

    # ============================================
    # FINAL SELECTION
    # ============================================

    elif new_status == "SELECTED":

        if round_ids:

            source_round = round_ids[-1]
            source_status = "SHORTLISTED"
            target_round = source_round

        if round_id is not None and round_id != source_round:
            raise ValidationError(
                "Final selection must occur after the last round"
            )

    # ============================================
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

        if status == "REJECTED":
            application.edit_allowed = False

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
            "edit_allowed",
            "updated_at"
        ],
        batch_size=500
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


