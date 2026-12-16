from django.utils import timezone
import re
from decimal import Decimal, InvalidOperation
from django.utils.dateparse import parse_date, parse_datetime
from database.models import Degrees, Programs, JobPostings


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