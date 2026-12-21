
import re

from collections.abc import Mapping
from datetime import date
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP

from cryptography.fernet import Fernet, InvalidToken

from django.conf import settings
from django.db import transaction
from django.db.models import F
from django.utils import timezone

from django.core.validators import validate_email
from django.core.exceptions import (
    ValidationError as DjangoValidationError
)

from rest_framework.exceptions import (
    ValidationError,
    NotFound,
    PermissionDenied
)

from database.models import (
    Students,
    StudentPersonal,
    StudentAcademics,
    StudentSemesterResults,
    SemesterSetting,
    StudentQualifications,
    Degrees,
    Programs,
    Files,
    QualificationDocuments,
    StudentResumes
)


# ==================================================
# 1. CONSTANTS
# ==================================================

PERSONAL_FIELDS = [
    "personal_email",
    "phone_no",
    "whatsapp_no",
    "date_of_birth",
    "gender",
    "aadhaar_no",
    "pan_no"
]

ACADEMIC_FIELDS = [
    "program_id",
    "admission_year",
    "graduation_year",
    "cgpa",
    "calculated_cgpa",
    "official_cgpa",
    "active_backlogs",
    "total_backlogs",
    "lateral_entry",
    "education_gap_years",
    "profile_verified",
    "verified_at"
]

QUALIFICATION_FIELDS = [
    "qualification_id",
    "qualification_type",
    "qualification_title",
    "institution_name",
    "board_or_university",
    "admission_year",
    "passing_year",
    "percentage",
    "cgpa",
    "cgpa_scale",
    "verified",
    "updated_at"
]

QUALIFICATION_TYPES = {
    "CLASS_10",
    "CLASS_12",
    "DIPLOMA",
    "UG",
    "PG",
    "PHD",
    "OTHER"
}

MAX_BIGINT = 9223372036854775807


# ==================================================
# 2. VALIDATORS
# ==================================================

def invalid(field, message):

    raise ValidationError({
        field: message
    })


def validate_payload(data):

    if not isinstance(data, Mapping):
        raise ValidationError("Expected a JSON object")


def validate_text(value, field, max_length):

    if not isinstance(value, str):
        invalid(field, "Must be a string")

    value = value.strip()

    if not value or len(value) > max_length:
        invalid(field, "Invalid length")

    return value


def validate_regex(value, field, pattern):

    if not isinstance(value, str):
        invalid(field, "Must be a string")

    if not re.fullmatch(pattern, value):
        invalid(field, "Invalid format")

    return value


def validate_email_address(value, field):

    value = validate_text(value, field, 254)

    try:
        validate_email(value)

    except DjangoValidationError:
        invalid(field, "Invalid email address")

    return value


def validate_phone(value, field):

    return validate_regex(
        value,
        field,
        r"[6-9][0-9]{9}"
    )


def validate_aadhaar(value, field):

    return validate_regex(
        value,
        field,
        r"[2-9][0-9]{11}"
    )


def validate_pan(value, field):

    return validate_regex(
        value,
        field,
        r"[A-Z]{5}[0-9]{4}[A-Z]"
    )


def validate_integer(
    value,
    field,
    minimum=0,
    maximum=2147483647
):

    if isinstance(value, bool):
        invalid(field, "Must be an integer")

    if not isinstance(value, (int, str)):
        invalid(field, "Must be an integer")

    if not re.fullmatch(r"-?[0-9]+", str(value)):
        invalid(field, "Must be an integer")

    try:
        value = int(value)

    except (ValueError, OverflowError):
        invalid(field, "Invalid integer")

    if not minimum <= value <= maximum:
        invalid(
            field,
            f"Must be between {minimum} and {maximum}"
        )

    return value


def validate_decimal(
    value,
    field,
    minimum=0,
    maximum=10
):

    if isinstance(value, bool):
        invalid(field, "Invalid decimal value")

    try:
        value = Decimal(str(value))

    except (InvalidOperation, ValueError):
        invalid(field, "Invalid decimal value")

    if not value.is_finite():
        invalid(field, "Invalid decimal value")

    minimum = Decimal(str(minimum))
    maximum = Decimal(str(maximum))

    if not minimum <= value <= maximum:
        invalid(
            field,
            f"Must be between {minimum} and {maximum}"
        )

    if value.as_tuple().exponent < -2:
        invalid(
            field,
            "Maximum two decimal places allowed"
        )

    return value


def validate_boolean(value, field):

    if not isinstance(value, bool):
        invalid(field, "Must be true or false")

    return value


def validate_date_of_birth(value, field):

    validate_regex(
        value,
        field,
        r"[0-9]{4}-[0-9]{2}-[0-9]{2}"
    )

    try:
        value = date.fromisoformat(value)

    except ValueError:
        invalid(field, "Invalid date")

    if value > date.today():
        invalid(field, "Date cannot be in the future")

    return value


def validate_year(value, field):

    return validate_integer(
        value,
        field,
        1900,
        2100
    )


def validate_program(value, field):

    program_id = validate_integer(
        value,
        field,
        1
    )

    if not Programs.objects.filter(
        program_id=program_id,
        is_active=True
    ).exists():

        invalid(field, "Invalid or inactive program")

    return program_id


def validate_qualification_type(value):

    if (
        not isinstance(value, str)
        or value not in QUALIFICATION_TYPES
    ):

        invalid(
            "qualification_type",
            "Invalid qualification type"
        )

    return value


# ==================================================
# 3. ENCRYPTION AND MASKING
# ==================================================

def encrypt_value(value):

    cipher = Fernet(
        settings.FIELD_ENCRYPTION_KEY
    )

    return cipher.encrypt(
        value.encode()
    ).decode()


def decrypt_value(value):

    cipher = Fernet(
        settings.FIELD_ENCRYPTION_KEY
    )

    return cipher.decrypt(
        value.encode()
    ).decode()


def mask_value(value):

    if value is None:
        return None

    try:
        value = decrypt_value(value)
    except (InvalidToken, ValueError):
        # Never echo a malformed or legacy identifier, even partially.
        return "****"
    if len(value) not in (10, 12):
        return "****"

    return "*" * (len(value) - 4) + value[-4:]


# ==================================================
# 4. COMMON STUDENT FUNCTIONS
# ==================================================

def student_exists(reg_no):

    return Students.objects.filter(
        reg_no=reg_no,
        is_active=True
    ).exists()


def lock_student(reg_no):

    student = Students.objects.select_for_update().filter(
        reg_no=reg_no,
        is_active=True
    ).first()

    if student is None:
        raise NotFound("Student not found")

    return student


# ==================================================
# 5. FILL EMPTY FIELDS AND UPDATE EDITABLE CONTACTS
# ==================================================

def fill_profile_fields(instance, data, rules, *, editable=()):

    updated_fields = []

    for field, validator in rules.items():

        # Field not present in JSON
        if field not in data:
            continue

        previous = getattr(instance, field)
        if previous is not None and field not in editable:
            continue

        # Ignore incoming NULL values
        if data[field] is None:
            continue

        value = validator(
            data[field],
            field
        )

        if value == previous:
            continue

        setattr(
            instance,
            field,
            value
        )

        updated_fields.append(field)

    return updated_fields


# ==================================================
# 6. PERSONAL DETAILS - GET
# ==================================================

def get_personal_details(reg_no):

    student = Students.objects.filter(
        reg_no=reg_no,
        is_active=True
    ).values(
        "reg_no",
        "name",
        "email"
    ).first()

    if student is None:
        raise NotFound("Student not found")

    personal = StudentPersonal.objects.filter(
        reg_no=reg_no
    ).values(
        *PERSONAL_FIELDS
    ).first()

    if personal is None:

        personal = dict.fromkeys(
            PERSONAL_FIELDS,
            None
        )

    personal["aadhaar_no"] = mask_value(
        personal["aadhaar_no"]
    )

    personal["pan_no"] = mask_value(
        personal["pan_no"]
    )

    student.update(personal)

    return student


# ==================================================
# 7. PERSONAL DETAILS - POST
# ==================================================

@transaction.atomic
def save_personal_details(reg_no, data):

    validate_payload(data)

    student = lock_student(reg_no)

    updated_fields = []

    # Name belongs to students table
    if (
        student.name is None
        and data.get("name") is not None
    ):

        student.name = validate_text(
            data["name"],
            "name",
            150
        )

        student.save(
            update_fields=["name"]
        )

        updated_fields.append("name")

    personal = StudentPersonal.objects.filter(
        reg_no=reg_no
    ).first()

    if personal is None:

        personal = StudentPersonal(
            reg_no_id=reg_no
        )

    rules = {

        "personal_email":
            validate_email_address,

        "phone_no":
            validate_phone,

        "whatsapp_no":
            validate_phone,

        "date_of_birth":
            validate_date_of_birth,

        "gender":
            lambda value, field:
                validate_text(value, field, 20),

        "aadhaar_no":
            lambda value, field:
                encrypt_value(
                    validate_aadhaar(value, field)
                ),

        "pan_no":
            lambda value, field:
                encrypt_value(
                    validate_pan(value, field)
                )
    }

    fields = fill_profile_fields(
        personal,
        data,
        rules,
        editable={"personal_email", "phone_no", "whatsapp_no"},
    )

    if fields:

        if personal._state.adding:

            personal.save(
                force_insert=True
            )

        else:

            personal.save(
                update_fields=fields
            )

        updated_fields.extend(fields)

    return {
        "message": "Personal details saved",
        "updated_fields": updated_fields
    }


# ==================================================
# 8. ACADEMIC DETAILS - GET
# ==================================================

def get_academic_details(reg_no):

    academic = StudentAcademics.objects.filter(
        reg_no=reg_no
    ).values(
        *ACADEMIC_FIELDS,

        degree_id=F(
            "program__degree_id"
        ),

        degree_code=F(
            "program__degree__degree_code"
        ),

        degree_name=F(
            "program__degree__degree_name"
        ),

        specialization=F(
            "program__specialization"
        ),

        mode=F(
            "program__mode"
        )

    ).first()

    if academic is None:

        academic = dict.fromkeys(
            ACADEMIC_FIELDS + [
                "degree_id",
                "degree_code",
                "degree_name",
                "specialization",
                "mode"
            ],
            None
        )

    academic["reg_no"] = reg_no

    academic["semester_results"] = list(

        StudentSemesterResults.objects.filter(
            reg_no=reg_no
        ).values(
            "semester",
            "sgpa"
        ).order_by("semester")

    )

    completed = {row["semester"] for row in academic["semester_results"] if row["sgpa"] is not None}
    academic["available_semesters"] = [
        {"semester": rule.semester, "credits": rule.credits}
        for rule in semester_rules(academic["admission_year"], academic["program_id"])
        if rule.enabled and rule.semester not in completed
    ]

    academic["profile_verified"] = int(
        academic.get("profile_verified") == 1
        and academic.get("cgpa") is not None
    )
    if not academic["profile_verified"]:
        academic["verified_at"] = None

    return academic


# ==================================================
# 9. CGPA CALCULATION
# ==================================================

def semester_rules(batch_year, program_id):
    return SemesterSetting.objects.filter(
        batch_year=batch_year, program_id=program_id
    ).order_by("semester")


def weighted_cgpa(results, credits):
    weighted_sum = Decimal("0")
    total_credits = Decimal("0")
    for semester, sgpa in results:
        if semester not in credits:
            invalid("semester_results", f"Missing credit weight for semester {semester}")
        weighted_sum += sgpa * credits[semester]
        total_credits += credits[semester]
    if not total_credits:
        return None
    return (weighted_sum / total_credits).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def calculate_cgpa(reg_no, academic):
    results = StudentSemesterResults.objects.filter(
        reg_no_id=reg_no, sgpa__isnull=False
    ).values_list("semester", "sgpa")
    # Closing entry must not erase a completed semester from the average.
    credits = dict(semester_rules(academic.admission_year, academic.program_id)
                   .values_list("semester", "credits"))
    return weighted_cgpa(results, credits)


# ==================================================
# 10. ACADEMIC DETAILS - POST
# ==================================================
def save_semester_results(reg_no, semester_results, academic):
    if not semester_results:
        return []
    enabled = set(semester_rules(academic.admission_year, academic.program_id)
                  .filter(enabled=True).values_list("semester", flat=True))

    inserted_semesters = []
    seen = set()
    if not academic.program_id:
        invalid("program_id", "A program is required for semester grades")
    maximum = academic.program.max_semesters

    for result in semester_results:

        validate_payload(result)

        if result.get("sgpa") is None:
            continue

        semester = validate_integer(
            result.get("semester"),
            "semester",
            1,
            maximum
        )
        if semester in seen:
            invalid("semester_results", "Duplicate semester")
        seen.add(semester)

        record = StudentSemesterResults.objects.filter(
            reg_no=reg_no,
            semester=semester
        ).first()

        # Ignore already populated SGPA
        if record is not None and record.sgpa is not None:
            continue

        if semester not in enabled:
            invalid("semester_results", f"Semester {semester} is not open for this batch and program")

        sgpa = validate_decimal(
            result["sgpa"],
            "sgpa",
            0,
            10
        )

        if record is None:

            StudentSemesterResults.objects.create(
                reg_no_id=reg_no,
                semester=semester,
                sgpa=sgpa
            )

        else:

            updated_count = StudentSemesterResults.objects.filter(
                reg_no=reg_no,
                semester=semester,
                sgpa__isnull=True
            ).update(sgpa=sgpa)

            if not updated_count:
                continue

        inserted_semesters.append(semester)

    return inserted_semesters


def validate_backlog_counts(academic):
    if (academic.active_backlogs is not None and academic.total_backlogs is not None
            and academic.active_backlogs > academic.total_backlogs):
        invalid("active_backlogs", "Cannot exceed total backlogs")


@transaction.atomic
def save_academic_details(reg_no, data):

    validate_payload(data)

    lock_student(reg_no)

    academic = StudentAcademics.objects.select_for_update().filter(
        reg_no=reg_no
    ).first()

    if academic is None:

        academic = StudentAcademics(

            reg_no_id=reg_no,

            profile_verified=0
        )

    # Only student-editable academic fields
    rules = {

        "program_id":
            validate_program,

        "admission_year":
            validate_year,

        "graduation_year":
            validate_year,

        "lateral_entry":
            validate_boolean,

        "active_backlogs": validate_integer,
        "total_backlogs": validate_integer,

        "education_gap_years":
            lambda value, field:
                validate_integer(
                    value,
                    field,
                    0,
                    32767
                )
    }

    updated_fields = fill_profile_fields(
        academic,
        data,
        rules
    )
    validate_backlog_counts(academic)

    # Validate academic years
    if (
        {"admission_year", "graduation_year"}
        .intersection(updated_fields)
        and academic.admission_year is not None
        and academic.graduation_year is not None
        and academic.graduation_year
            < academic.admission_year
    ):

        invalid(
            "graduation_year",
            "Invalid graduation year"
        )

    # Retrieve incoming semester results
    semester_results = data.get(
        "semester_results"
    )

    if semester_results is None:
        semester_results = []

    if not isinstance(semester_results, list):

        invalid(
            "semester_results",
            "Must be an array"
        )

    # Ignore incomplete SGPA entries.
    pending_results = []
    for result in semester_results:
        validate_payload(result)
        if result.get("sgpa") is not None:
            pending_results.append(result)

    # Save the parent record before inserting semester results.
    if academic._state.adding:
        if updated_fields or pending_results:
            academic.save(force_insert=True)
    elif updated_fields:
        academic.save(update_fields=updated_fields)

    # Save each SGPA against its actual semester number.
    inserted_semesters = save_semester_results(
        reg_no,
        pending_results,
        academic
    )

    # Recalculate CGPA and reset verification when an SGPA was saved.
    if inserted_semesters:
        changes = {
            "profile_verified": 0,
            "verified_at": None,
        }
        cgpa = calculate_cgpa(reg_no, academic)

        changes["calculated_cgpa"] = cgpa
        if academic.official_cgpa is None:
            changes["cgpa"] = cgpa

        StudentAcademics.objects.filter(
            reg_no=reg_no
        ).update(**changes)

    return {
        "message": "Academic details saved",
        "updated_fields": updated_fields,
        "inserted_semesters": inserted_semesters
    }


# ==================================================
# 11. FILE OWNERSHIP VALIDATION
# ==================================================

def validate_file_ids(reg_no, file_ids):

    if file_ids is None:
        return []

    if not isinstance(file_ids, list):

        invalid(
            "file_ids",
            "Must be an array"
        )

    file_ids = list(dict.fromkeys(

        validate_integer(
            file_id,
            "file_id",
            1,
            MAX_BIGINT
        )

        for file_id in file_ids

    ))

    if not file_ids:
        return []

    # Ensure all uploaded files belong
    # to the authenticated student
    owned_files = set(

        Files.objects.select_for_update().filter(

            file_id__in=file_ids,

            uploaded_by_student=reg_no

        ).values_list(
            "file_id",
            flat=True
        )

    )

    if set(file_ids) != owned_files:

        invalid(
            "file_ids",
            "Invalid or unauthorized file"
        )

    return file_ids


# ==================================================
# 12. OTHER QUALIFICATIONS - GET
# ==================================================

def get_qualifications(reg_no):

    qualifications = list(

        StudentQualifications.objects.filter(

            reg_no=reg_no

        ).values(

            *QUALIFICATION_FIELDS

        ).order_by(

            F("passing_year").asc(
                nulls_last=True
            ),

            "qualification_id"
        )

    )

    documents = QualificationDocuments.objects.filter(

        qualification__reg_no=reg_no

    ).values(

        "qualification_id",

        "file_id",

        file_name=F(
            "file__file_name"
        ),

        file_type=F(
            "file__file_type"
        ),

        file_size=F(
            "file__file_size"
        ),

        uploaded_at=F(
            "file__uploaded_at"
        )

    ).order_by(
        "file__uploaded_at"
    )

    document_map = {}

    for document in documents:

        qualification_id = document.pop(
            "qualification_id"
        )

        document_map.setdefault(
            qualification_id,
            []
        ).append(document)

    for qualification in qualifications:

        qualification["documents"] = (
            document_map.get(
                qualification["qualification_id"],
                []
            )
        )

    return qualifications


# ==================================================
# 13. OTHER QUALIFICATIONS - POST
# ==================================================

@transaction.atomic
def save_qualification(reg_no, data):

    validate_payload(data)

    lock_student(reg_no)

    qualification_id = data.get(
        "qualification_id"
    )

    # ----------------------------------------------
    # Update existing qualification
    # ----------------------------------------------

    if qualification_id is not None:

        qualification_id = validate_integer(
            qualification_id,
            "qualification_id",
            1,
            MAX_BIGINT
        )

        qualification = (
            StudentQualifications.objects
            .select_for_update()
            .filter(
                qualification_id=qualification_id,
                reg_no=reg_no
            ).first()
        )

        if qualification is None:
            raise NotFound(
                "Qualification not found"
            )

        # Ignore modifications to verified records
        if qualification.verified == 1:

            return {
                "message":
                    "Qualification already verified",

                "qualification_id":
                    qualification_id,

                "updated_fields": [],

                "attached_files": []
            }

    # ----------------------------------------------
    # Create new qualification
    # ----------------------------------------------

    else:

        qualification_type = (
            validate_qualification_type(
                data.get("qualification_type")
            )
        )

        # Prevent duplicate school qualifications
        if qualification_type in {
            "CLASS_10",
            "CLASS_12"
        }:

            if StudentQualifications.objects.filter(

                reg_no=reg_no,

                qualification_type=qualification_type

            ).exists():

                invalid(
                    "qualification_type",
                    "Qualification already exists"
                )

        qualification = StudentQualifications(

            reg_no_id=reg_no,

            qualification_type=qualification_type,

            verified=0
        )

    # ----------------------------------------------
    # Allowed qualification fields
    # ----------------------------------------------

    rules = {

        "qualification_title":
            lambda value, field:
                validate_text(value, field, 150),

        "institution_name":
            lambda value, field:
                validate_text(value, field, 200),

        "board_or_university":
            lambda value, field:
                validate_text(value, field, 200),

        "admission_year":
            validate_year,

        "passing_year":
            validate_year,

        "percentage":
            lambda value, field:
                validate_decimal(
                    value, field, 0, 100
                ),

        "cgpa":
            lambda value, field:
                validate_decimal(
                    value, field, 0, 999.99
                ),

        "cgpa_scale":
            lambda value, field:
                validate_decimal(
                    value, field, 0.01, 999.99
                )
    }

    updated_fields = fill_profile_fields(
        qualification,
        data,
        rules
    )

    # Validate qualification years
    if (
        {"admission_year", "passing_year"}
        .intersection(updated_fields)
        and qualification.admission_year is not None
        and qualification.passing_year is not None
        and qualification.passing_year
            < qualification.admission_year
    ):

        invalid(
            "passing_year",
            "Invalid passing year"
        )

    # Validate previous qualification CGPA
    if (
        {"cgpa", "cgpa_scale"}
        .intersection(updated_fields)
        and qualification.cgpa is not None
        and qualification.cgpa_scale is not None
        and qualification.cgpa
            > qualification.cgpa_scale
    ):

        invalid(
            "cgpa",
            "CGPA exceeds its maximum scale"
        )

    # ----------------------------------------------
    # Validate supporting documents
    # ----------------------------------------------

    file_ids = validate_file_ids(

        reg_no,

        data.get("file_ids")
    )

    # Every new qualification must have
    # at least one supporting document
    if qualification._state.adding and not file_ids:

        invalid(
            "file_ids",
            "Supporting document required"
        )

    # ----------------------------------------------
    # Save qualification
    # ----------------------------------------------

    if qualification._state.adding:

        qualification.updated_at = timezone.now()

        qualification.save(
            force_insert=True
        )

    elif updated_fields or file_ids:

        qualification.updated_at = timezone.now()

        qualification.save(

            update_fields=(
                updated_fields + ["updated_at"]
            )

        )

    # ----------------------------------------------
    # Link supporting documents
    # ----------------------------------------------

    attached_files = []

    for file_id in file_ids:

        _, created = (
            QualificationDocuments.objects
            .get_or_create(

                qualification_id=(
                    qualification.qualification_id
                ),

                file_id=file_id

            )
        )

        if created:
            attached_files.append(file_id)

    return {

        "message":
            "Qualification saved",

        "qualification_id":
            qualification.qualification_id,

        "updated_fields":
            updated_fields,

        "attached_files":
            attached_files
    }


# ==================================================
# 14. OTHER QUALIFICATIONS - DELETE
# ==================================================

@transaction.atomic
def delete_qualification(
    reg_no,
    qualification_id
):

    lock_student(reg_no)

    qualification_id = validate_integer(

        qualification_id,

        "qualification_id",

        1,

        MAX_BIGINT
    )

    qualification = (
        StudentQualifications.objects
        .select_for_update()
        .filter(

            qualification_id=qualification_id,

            reg_no=reg_no

        ).first()
    )

    if qualification is None:
        raise NotFound(
            "Qualification not found"
        )

    # Verified qualification cannot be deleted
    if qualification.verified == 1:

        raise PermissionDenied(
            "Verified qualification cannot be deleted"
        )

    # Remove document mappings
    QualificationDocuments.objects.filter(

        qualification_id=qualification_id

    ).delete()

    # Delete qualification
    qualification.delete()

    # Actual files remain in the master files table.
    # Physical deletion is handled by filemanager
    # after checking all remaining references.

    return {
        "message": "Qualification deleted",
        "qualification_id": qualification_id
    }


# ==================================================
# 15. DEGREES - GET
# ==================================================

def get_degrees():

    return list(

        Degrees.objects.values(

            "degree_id",

            "degree_code",

            "degree_name",

            "level"

        ).order_by(
            "level",
            "degree_name"
        )

    )


# ==================================================
# 16. PROGRAMS - GET
# ==================================================

def get_programs(degree_id=None):

    programs = Programs.objects.filter(
        is_active=True
    )

    if degree_id is not None:

        degree_id = validate_integer(
            degree_id,
            "degree_id",
            1
        )

        programs = programs.filter(
            degree_id=degree_id
        )

    return list(
        programs.values(
            "program_id",
            "degree_id",
            "course_name",
            "max_semesters",
            "specialization",
            "mode",
            degree_code=F("degree__degree_code"),
            degree_name=F("degree__degree_name")
        ).order_by(
            "degree_name",
            "course_name",
            "specialization"
        )
    )


# ==================================================
# 17. RESUMES - GET
# ==================================================

def get_resumes(reg_no):

    return list(

        StudentResumes.objects.filter(

            reg_no=reg_no

        ).values(

            "file_id",

            file_name=F(
                "file__file_name"
            ),

            file_type=F(
                "file__file_type"
            ),

            file_size=F(
                "file__file_size"
            ),

            uploaded_at=F(
                "file__uploaded_at"
            )

        ).order_by(
            "-file__uploaded_at"
        )

    )


# ==================================================
# 18. RESUMES - POST
# ==================================================

@transaction.atomic
def save_resume(reg_no, data):

    validate_payload(data)

    lock_student(reg_no)

    file_ids = validate_file_ids(

        reg_no,

        data.get("file_ids")
    )

    if not file_ids:

        invalid(
            "file_ids",
            "At least one resume is required"
        )

    attached_files = []

    for file_id in file_ids:

        _, created = (
            StudentResumes.objects.get_or_create(

                reg_no_id=reg_no,

                file_id=file_id

            )
        )

        if created:
            attached_files.append(file_id)

    return {

        "message": "Resumes saved",

        "attached_files": attached_files
    }


# ==================================================
# 19. RESUMES - DELETE
# ==================================================

@transaction.atomic
def delete_resume(reg_no, file_id):

    lock_student(reg_no)

    file_id = validate_integer(

        file_id,

        "file_id",

        1,

        MAX_BIGINT
    )

    deleted_count, _ = (
        StudentResumes.objects.filter(

            reg_no=reg_no,

            file_id=file_id

        ).delete()
    )

    if deleted_count == 0:

        raise NotFound(
            "Resume not found"
        )

    # Only the resume mapping is removed.
    # The master file is not physically deleted
    # because it may have other references.

    return {

        "message": "Resume deleted",

        "file_id": file_id
    }


import logging
from utils import filemanager

logger = logging.getLogger(__name__)


def upload_resumes(request, reg_no, uploaded_files):

    if not uploaded_files:
        raise ValidationError("At least one file is required")

    # Validate all files before uploading anything.
    for file in uploaded_files:
        filemanager.validate_file(file)

    uploaded = []

    try:

        for file in uploaded_files:

            document = filemanager.upload_file(
                request, file
            )

            uploaded.append(document)

        result = save_resume(
            reg_no,
            {
                "file_ids": [
                    document["file_id"]
                    for document in uploaded
                ]
            }
        )

        return {
            **result,
            "files": uploaded
        }

    except Exception:

        # Clean up newly uploaded files if resume attachment fails.
        for document in uploaded:

            try:
                filemanager.delete_file(
                    request,
                    document["file_id"]
                )

            except Exception:
                logger.exception(
                    "Resume upload cleanup failed for file %s",
                    document["file_id"]
                )

        raise


@transaction.atomic
def remove_resume_with_file(request, reg_no, file_id):

    result = delete_resume(reg_no, file_id)

    try:

        filemanager.delete_file(
            request,
            result["file_id"]
        )

        result["file_record_deleted"] = True

    except filemanager.FileInUse:

        # Keep the file if another record still references it.
        result["file_record_deleted"] = False

    return result
