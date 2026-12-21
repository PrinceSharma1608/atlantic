"""TPO controls for semester entry and batch-specific CGPA weights."""

from collections import defaultdict
from decimal import Decimal

from django.db import transaction

from biodata.services import (
    invalid, semester_rules, validate_boolean, validate_decimal, validate_integer,
    validate_payload, validate_program, validate_year, weighted_cgpa,
)
from database.models import Programs, SemesterSetting, StudentAcademics, StudentSemesterResults


def list_settings(params):
    rules = SemesterSetting.objects.order_by("batch_year", "program_id", "semester")
    if "batch_year" in params:
        rules = rules.filter(batch_year=validate_year(params["batch_year"], "batch_year"))
    if "program_id" in params:
        rules = rules.filter(program_id=validate_integer(params["program_id"], "program_id", 1))
    return list(rules.values("batch_year", "program_id", "semester", "credits", "enabled"))


def _recalculate(academics, rule):
    credits = dict(semester_rules(rule.batch_year, rule.program_id)
                   .values_list("semester", "credits"))
    results = defaultdict(dict)
    for reg_no, semester, sgpa in StudentSemesterResults.objects.filter(
        reg_no_id__in=[row.pk for row in academics], sgpa__isnull=False
    ).values_list("reg_no_id", "semester", "sgpa"):
        results[reg_no][semester] = sgpa

    changed = []
    for row in academics:
        grades = results[row.pk]
        if rule.semester not in grades:
            continue
        # Never publish a partial average while historical weights are being set up.
        row.calculated_cgpa = weighted_cgpa(grades.items(), credits) if grades.keys() <= credits.keys() else None
        if row.official_cgpa is None:
            row.cgpa = row.calculated_cgpa
            row.profile_verified = 0
            row.verified_at = None
        changed.append(row)
    StudentAcademics.objects.bulk_update(
        changed, ["calculated_cgpa", "cgpa", "profile_verified", "verified_at"], batch_size=500
    )
    return len(changed)


@transaction.atomic
def configure_semester(data):
    validate_payload(data)
    if set(data) - {"batch_year", "program_id", "semester", "credits", "enabled"}:
        invalid("semester", "Unexpected semester setting")
    batch = validate_year(data.get("batch_year"), "batch_year")
    program = validate_program(data.get("program_id"), "program_id")
    if not {"credits", "enabled"}.intersection(data):
        invalid("credits", "Provide credits or enabled")

    # Serialize changes for a program, including concurrent creation of the first rule.
    branch = Programs.objects.select_for_update(no_key=True).get(pk=program)
    semester = validate_integer(data.get("semester"), "semester", 1, branch.max_semesters)
    rule = semester_rules(batch, program).filter(semester=semester).first()
    previous = rule.credits if rule else None
    credits = validate_decimal(data.get("credits", previous), "credits",
                               Decimal("0.01"), Decimal("9999.99"))
    enabled = validate_boolean(data.get("enabled", rule.enabled if rule else True), "enabled")
    academics = StudentAcademics.objects.select_for_update().filter(
        admission_year=batch, program_id=program
    ).order_by("reg_no_id")
    # Take the same academic locks as student writes before changing the weights.
    cohort = list(academics) if credits != previous else []
    rule, _ = SemesterSetting.objects.update_or_create(
        batch_year=batch, program_id=program, semester=semester,
        defaults={"credits": credits, "enabled": enabled},
    )
    updated = _recalculate(cohort, rule) if cohort else 0
    return {
        "batch_year": batch, "program_id": program, "semester": semester,
        "credits": credits, "enabled": enabled, "academics_updated": updated,
    }


@transaction.atomic
def set_semester_limit(data):
    validate_payload(data)
    if set(data) != {"program_id", "max_semesters"}:
        invalid("max_semesters", "Provide program_id and max_semesters")
    program_id = validate_program(data["program_id"], "program_id")
    maximum = validate_integer(data["max_semesters"], "max_semesters", 1, 20)
    branch = Programs.objects.select_for_update(no_key=True).get(pk=program_id)
    if (SemesterSetting.objects.filter(program_id=program_id, semester__gt=maximum).exists()
            or StudentSemesterResults.objects.filter(
                reg_no__program_id=program_id, semester__gt=maximum
            ).exists()):
        invalid("max_semesters", "Existing semester settings or grades exceed this limit")
    branch.max_semesters = maximum
    branch.save(update_fields=["max_semesters"])
    return {"program_id": program_id, "max_semesters": maximum}
