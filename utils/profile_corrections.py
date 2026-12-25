"""Isolated TPO/student profile correction services.

Student proposals never modify biodata. TPO changes and request resolution
commit atomically, with the same per-student lock used by biodata writes.
"""
import json
from collections.abc import Mapping

from django.core.serializers.json import DjangoJSONEncoder
from django.db import transaction
from django.utils import timezone
from rest_framework.exceptions import NotFound

from database.models import (
    Students, StudentPersonal, StudentAcademics, StudentSemesterResults,
    StudentQualifications, ProfileCorrectionRequests, QualificationDocuments,
)
from biodata.services import (
    invalid, validate_text, validate_email_address, validate_phone,
    validate_date_of_birth, validate_integer, validate_decimal,
    validate_boolean, validate_year, validate_program,
    lock_student, get_academic_details, calculate_cgpa, validate_backlog_counts,
    MAX_BIGINT,
)


STATUSES = {"PENDING", "RESOLVED", "REJECTED"}
PERSONAL_RULES = {
    "name": lambda v, f: validate_text(v, f, 150),
    "personal_email": validate_email_address,
    "phone_no": validate_phone,
    "whatsapp_no": validate_phone,
    "date_of_birth": validate_date_of_birth,
    "gender": lambda v, f: validate_text(v, f, 20),
}
ACADEMIC_RULES = {
    "program_id": validate_program,
    "admission_year": validate_year,
    "graduation_year": validate_year,
    "cgpa": validate_decimal,
    "active_backlogs": validate_integer,
    "total_backlogs": validate_integer,
    "lateral_entry": validate_boolean,
    "education_gap_years": lambda v, f: validate_integer(v, f, 0, 32767),
}
QUALIFICATION_RULES = {
    "qualification_title": lambda v, f: validate_text(v, f, 150),
    "institution_name": lambda v, f: validate_text(v, f, 200),
    "board_or_university": lambda v, f: validate_text(v, f, 200),
    "admission_year": validate_year,
    "passing_year": validate_year,
    "percentage": lambda v, f: validate_decimal(v, f, 0, 100),
    "cgpa": lambda v, f: validate_decimal(v, f, 0, 999.99),
    "cgpa_scale": lambda v, f: validate_decimal(v, f, 0.01, 999.99),
}
NULLABLE_ACADEMIC = {"program_id", "admission_year", "graduation_year", "cgpa"}
REQUEST_FIELDS = (
    "request_id", "reg_no_id", "reason", "requested_changes",
    "status", "created_at", "resolved_at", "resolved_by_id",
    "remark", "resolution",
)


def json_ready(value):
    return json.loads(json.dumps(value, cls=DjangoJSONEncoder))


def validate_object(data, field, allowed):
    if not isinstance(data, Mapping):
        invalid(field, "Must be a JSON object")
    unknown = set(data) - set(allowed)
    if unknown:
        invalid(field, "Unsupported fields: " + ", ".join(sorted(unknown)))


def normalize_fields(data, field, rules, nullable):
    validate_object(data, field, rules)
    result = {}
    for key, value in data.items():
        if value is None:
            if key not in nullable:
                invalid(key, "Cannot be null")
            result[key] = None
        else:
            result[key] = rules[key](value, key)
    return result


def require_registration(reg_no):
    if (not isinstance(reg_no, str) or len(reg_no) != 10
            or not reg_no.isascii() or not reg_no.isdigit()):
        invalid("reg_no", "Invalid registration number")
    return reg_no


FLAT_CHANGE_FIELDS = {
    "academic": {"active_backlogs", "total_backlogs"},
    "personal": {"name", "phone_no", "personal_email"},
}


def normalize_changes(changes, reg_no, *, allow_verification=False):
    validate_object(changes, "changes", {
        "personal", "academic", "semester_results", "qualifications",
        *FLAT_CHANGE_FIELDS["academic"], *FLAT_CHANGE_FIELDS["personal"],
    })
    # The profile and correction forms also send individual fields directly
    # under changes. Keep one nested representation for validation and audit.
    changes = dict(changes)
    for section, fields in FLAT_CHANGE_FIELDS.items():
        flat = fields.intersection(changes)
        if not flat:
            continue
        nested = changes.get(section, {})
        if not isinstance(nested, Mapping):
            invalid(section, "Must be a JSON object")
        if flat.intersection(nested):
            invalid(section, "Provide each field only once")
        changes[section] = {**nested, **{key: changes.pop(key) for key in flat}}
    result = {}
    if "personal" in changes:
        result["personal"] = normalize_fields(
            changes["personal"], "personal", PERSONAL_RULES, set(PERSONAL_RULES)
        )
    if "academic" in changes:
        result["academic"] = normalize_fields(
            changes["academic"], "academic", ACADEMIC_RULES, NULLABLE_ACADEMIC
        )
    if "semester_results" in changes:
        rows = changes["semester_results"]
        if not isinstance(rows, list) or len(rows) > 20:
            invalid("semester_results", "Expected an array of up to 20 results")
        seen = set()
        result["semester_results"] = []
        for row in rows:
            validate_object(row, "semester_results", {"semester", "sgpa"})
            semester = validate_integer(row.get("semester"), "semester", 1, 32767)
            if semester in seen:
                invalid("semester_results", "Duplicate semester")
            if "sgpa" not in row:
                invalid("sgpa", "Required")
            seen.add(semester)
            sgpa = None if row["sgpa"] is None else validate_decimal(row["sgpa"], "sgpa")
            result["semester_results"].append({"semester": semester, "sgpa": sgpa})
    if "qualifications" in changes:
        rows = changes["qualifications"]
        if not isinstance(rows, list) or len(rows) > 30:
            invalid("qualifications", "Expected an array of up to 30 qualifications")
        result["qualifications"] = []
        rules = dict(QUALIFICATION_RULES)
        if allow_verification:
            rules["verified"] = validate_boolean
        seen = set()
        for row in rows:
            validate_object(row, "qualification", set(rules) | {"qualification_id"})
            qid = validate_integer(row.get("qualification_id"), "qualification_id", 1, MAX_BIGINT)
            if qid in seen:
                invalid("qualifications", "Duplicate qualification")
            seen.add(qid)
            if not StudentQualifications.objects.filter(
                reg_no_id=reg_no, qualification_id=qid
            ).exists():
                raise NotFound("Qualification not found")
            values = normalize_fields(
                {k: v for k, v in row.items() if k != "qualification_id"},
                "qualification", rules, set(QUALIFICATION_RULES)
            )
            if not values:
                invalid("qualifications", "No qualification changes")
            result["qualifications"].append({"qualification_id": qid, **values})
    return {k: v for k, v in result.items() if v}


def serialize_request(row):
    row = dict(row)
    row["reg_no"] = row.pop("reg_no_id")
    row["resolved_by"] = row.pop("resolved_by_id")
    return row


@transaction.atomic
def create_profile_request(reg_no, data):
    validate_object(data, "request", {"reason", "changes"})
    lock_student(reg_no)
    reason = validate_text(data.get("reason"), "reason", 2000)
    changes = normalize_changes(data.get("changes", {}), reg_no)
    if not changes:
        invalid("changes", "Propose at least one profile change")
    record = ProfileCorrectionRequests.objects.create(
        reg_no_id=reg_no,
        reason=reason,
        requested_changes=json_ready(changes),
        status="PENDING",
        created_at=timezone.now(),
        resolution={},
    )
    return {"request_id": record.pk, "status": record.status,
            "created_at": record.created_at}


def list_profile_requests(*, reg_no=None, status=None, request_id=None,
                          limit=50, offset=0):
    queryset = ProfileCorrectionRequests.objects.all()
    if reg_no is not None:
        queryset = queryset.filter(reg_no_id=require_registration(reg_no))
    if status is not None:
        if status not in STATUSES:
            invalid("status", "Choose PENDING, RESOLVED or REJECTED")
        queryset = queryset.filter(status=status)
    if request_id is not None:
        queryset = queryset.filter(request_id=validate_integer(
            request_id, "request_id", 1, MAX_BIGINT
        ))
    limit = validate_integer(limit, "limit", 1, 200)
    offset = validate_integer(offset, "offset", 0, 2147483647)
    count = queryset.count()
    rows = queryset.order_by("-created_at", "-request_id").values(
        *REQUEST_FIELDS
    )[offset:offset + limit]
    return {"count": count, "limit": limit, "offset": offset,
            "requests": [serialize_request(row) for row in rows]}


def get_student_profile(reg_no):
    require_registration(reg_no)
    account = Students.objects.filter(reg_no=reg_no, is_active=True).values(
        "reg_no", "name", "email"
    ).first()
    if account is None:
        raise NotFound("Student not found")
    personal_fields = tuple(k for k in PERSONAL_RULES if k != "name")
    personal = StudentPersonal.objects.filter(reg_no_id=reg_no).values(
        *personal_fields
    ).first() or dict.fromkeys(personal_fields)
    academic = get_academic_details(reg_no)
    qualifications = list(StudentQualifications.objects.filter(
        reg_no_id=reg_no
    ).values("qualification_id", "qualification_type", "verified",
             *QUALIFICATION_RULES).order_by("qualification_id"))
    documents = {q["qualification_id"]: [] for q in qualifications}
    for qid, fid, name in QualificationDocuments.objects.filter(
        qualification__reg_no_id=reg_no, file__uploaded_by_student_id=reg_no,
        qualification_id__in=documents,
    ).values_list("qualification_id", "file_id", "file__file_name"):
        documents[qid].append({"file_id": fid, "file_name": name})
    for q in qualifications:
        q["documents"] = documents[q["qualification_id"]]
    return {"reg_no": reg_no, "email": account["email"],
            "personal": {"name": account["name"], **personal},
            "academic": academic, "qualifications": qualifications}


def set_fields(instance, values):
    changed = []
    for field, value in values.items():
        if getattr(instance, field) != value:
            setattr(instance, field, value)
            changed.append(field)
    return changed


def apply_personal(student, values):
    values = dict(values)
    if "name" in values:
        changed = set_fields(student, {"name": values.pop("name")})
        if changed:
            student.save(update_fields=changed)
    if values:
        row = StudentPersonal.objects.select_for_update().filter(
            reg_no_id=student.reg_no
        ).first()
        if row is None:
            StudentPersonal.objects.create(reg_no_id=student.reg_no, **values)
        else:
            changed = set_fields(row, values)
            if changed:
                row.save(update_fields=changed)


def apply_academic(reg_no, values, semesters, verification):
    if not values and not semesters and verification is None:
        return None
    academic = StudentAcademics.objects.select_for_update().filter(
        reg_no_id=reg_no
    ).first()
    if academic is None:
        academic = StudentAcademics(reg_no_id=reg_no, profile_verified=0)
    was_new = academic._state.adding
    values = dict(values)
    if "cgpa" in values:
        values["official_cgpa"] = values.pop("cgpa")
    changes = set_fields(academic, values)
    if (academic.admission_year is not None
            and academic.graduation_year is not None
            and academic.graduation_year < academic.admission_year):
        invalid("graduation_year", "Cannot precede admission year")
    validate_backlog_counts(academic)

    # Parent must exist before semester FK rows are written.
    if was_new:
        academic.save(force_insert=True)

    semester_changed = False
    if semesters and not academic.program_id:
        invalid("program_id", "A program is required for semester grades")
    for entry in semesters:
        if entry["semester"] > academic.program.max_semesters:
            invalid("semester", "Semester exceeds this program's limit")
        row = StudentSemesterResults.objects.select_for_update().filter(
            reg_no_id=reg_no, semester=entry["semester"]
        ).first()
        if row is None:
            if entry["sgpa"] is not None:
                StudentSemesterResults.objects.create(reg_no_id=reg_no, **entry)
                semester_changed = True
        elif row.sgpa != entry["sgpa"]:
            # Composite primary key: update by both key columns.
            StudentSemesterResults.objects.filter(
                reg_no_id=reg_no, semester=entry["semester"]
            ).update(sgpa=entry["sgpa"])
            semester_changed = True

    cohort_changed = bool({"program_id", "admission_year"}.intersection(changes))
    if semester_changed or cohort_changed:
        academic.calculated_cgpa = calculate_cgpa(reg_no, academic)
        changes.append("calculated_cgpa")
    if semester_changed or cohort_changed or "official_cgpa" in changes:
        academic.cgpa = (academic.official_cgpa if academic.official_cgpa is not None
                         else academic.calculated_cgpa)
        changes.append("cgpa")

    if verification is True:
        if academic.cgpa is None:
            invalid("cgpa_verified", "Cannot verify a missing CGPA")
        academic.profile_verified = 1
        academic.verified_at = timezone.now()
        changes += ["profile_verified", "verified_at"]
    elif verification is False or semester_changed or "cgpa" in changes:
        academic.profile_verified = 0
        academic.verified_at = None
        changes += ["profile_verified", "verified_at"]

    if changes:
        academic.save(update_fields=list(dict.fromkeys(changes)))
    return {"cgpa": academic.cgpa, "profile_verified": academic.effective_verification,
            "verified_at": academic.verified_at if academic.effective_verification else None}


def apply_qualifications(reg_no, rows):
    for values in rows:
        values = dict(values)
        qid = values.pop("qualification_id")
        verified = values.pop("verified", None)
        row = StudentQualifications.objects.select_for_update().filter(
            reg_no_id=reg_no, qualification_id=qid
        ).first()
        if row is None:
            raise NotFound("Qualification not found")
        changed = set_fields(row, values)
        if (row.admission_year is not None and row.passing_year is not None
                and row.passing_year < row.admission_year):
            invalid("passing_year", "Cannot precede admission year")
        if (row.cgpa is not None and row.cgpa_scale is not None
                and row.cgpa > row.cgpa_scale):
            invalid("cgpa", "CGPA exceeds its maximum scale")
        if verified and not QualificationDocuments.objects.filter(
            qualification_id=qid, file__uploaded_by_student_id=reg_no
        ).exists():
            invalid("verified", "Supporting document required for verification")
        if changed or verified is not None:
            # Corrections invalidate prior verification unless explicitly reviewed.
            row.verified = int(bool(verified))
            row.updated_at = timezone.now()
            row.save(update_fields=changed + ["verified", "updated_at"])


@transaction.atomic
def manage_student_profile(reg_no, data, tpo_id):
    require_registration(reg_no)
    validate_object(data, "request", {
        "changes", "cgpa_verified", "request_id", "status", "remark"
    })
    student = lock_student(reg_no)
    changes = normalize_changes(data.get("changes", {}), reg_no, allow_verification=True)
    verification = None
    if "cgpa_verified" in data:
        verification = validate_boolean(data["cgpa_verified"], "cgpa_verified")
    remark = None
    if "remark" in data:
        remark = validate_text(data["remark"], "remark", 2000)

    correction = None
    final_status = data.get("status")
    if "request_id" in data:
        request_id = validate_integer(data["request_id"], "request_id", 1, MAX_BIGINT)
        if not isinstance(final_status, str) or final_status not in {"RESOLVED", "REJECTED"}:
            invalid("status", "Choose RESOLVED or REJECTED when resolving a request")
        correction = ProfileCorrectionRequests.objects.select_for_update().filter(
            request_id=request_id, reg_no_id=reg_no
        ).first()
        if correction is None:
            raise NotFound("Correction request not found for this student")
        if correction.status != "PENDING":
            invalid("request_id", "This request has already been handled")
    elif "status" in data:
        invalid("request_id", "Required to change request status")

    if final_status == "REJECTED":
        if changes or verification is not None:
            invalid("status", "Rejecting a request cannot modify the profile")
        if not remark:
            invalid("remark", "A rejection reason is required")
        academic_result = None
    else:
        if not changes and verification is None and correction is None:
            invalid("changes", "Provide profile changes or cgpa_verified")
        apply_personal(student, changes.get("personal", {}))
        academic_result = apply_academic(
            reg_no, changes.get("academic", {}),
            changes.get("semester_results", []), verification
        )
        apply_qualifications(reg_no, changes.get("qualifications", []))

    if correction is not None:
        correction.status = final_status
        correction.resolved_at = timezone.now()
        correction.resolved_by_id = tpo_id
        correction.remark = remark
        correction.resolution = json_ready({
            "changes": changes, "academic_result": academic_result
        })
        correction.save(update_fields=[
            "status", "resolved_at", "resolved_by", "remark", "resolution"
        ])

    return {"message": "Student profile request processed",
            "reg_no": reg_no, "request_id": correction.pk if correction else None,
            "status": final_status, "academic_result": academic_result,
            "profile": get_student_profile(reg_no)}
