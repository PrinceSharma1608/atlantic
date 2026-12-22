from collections import defaultdict

from django.db.models import Q
from django.shortcuts import get_object_or_404
from rest_framework import serializers

from biodata.options import ProgramQuery, program_options, read_query
from database.models import (Programs, Students, StudentAcademics, JobApplications, JobPostings,
                             RegistrationBatch, SemesterSetting)
from placements.services import get_field_type
from .catalog import POSTED, job_catalog
from .services import (
    APPLICATION_STATUSES, BIODATA_FIELDS, PLACEMENT_GROUP_FIELDS, PLACEMENT_RULES,
    REPORT_COLUMNS, STUDENT_GROUP_FIELDS, SUPPORTED_FIELD_TYPES,
    progression_errors, recruitment_transition,
)


class StaffProgramQuery(ProgramQuery):
    include_inactive = serializers.BooleanField(default=False)


def staff_program_options(params):
    return program_options(**read_query(StaffProgramQuery, params))


class SemesterQuery(serializers.Serializer):
    program_id = serializers.IntegerField(min_value=1, max_value=2147483647)
    batch_year = serializers.IntegerField(min_value=1900, max_value=2100, required=False)


def semester_options(params):
    query = read_query(SemesterQuery, params)
    program = get_object_or_404(Programs, pk=query["program_id"], is_active=True)
    year = query.get("batch_year")
    rules = SemesterSetting.objects.filter(program=program)
    years = set(RegistrationBatch.objects.values_list("batch_year", flat=True))
    years.update(rules.values_list("batch_year", flat=True))
    years.update(StudentAcademics.objects.filter(program=program, admission_year__isnull=False)
                 .values_list("admission_year", flat=True).distinct())
    semesters = []
    if year is not None:
        years.add(year)
        saved = {r.semester: r for r in rules.filter(batch_year=year)}
        for n in range(1, program.max_semesters + 1):
            rule = saved.get(n)
            semesters.append({"semester": n, "label": f"Semester {n}", "configured": bool(rule),
                              "enabled": rule.enabled if rule else False,
                              "credits": rule.credits if rule else None})
    return {"program_id": program.pk, "max_semesters": program.max_semesters,
            "batches": sorted(years, reverse=True), "batch_year": year, "semesters": semesters}


class FormQuery(serializers.Serializer):
    job_id = serializers.IntegerField(min_value=1, max_value=9223372036854775807, required=False)


def form_options(params):
    job_id = read_query(FormQuery, params).get("job_id")
    fields = []
    if job_id:
        job = get_object_or_404(JobPostings, pk=job_id)
        fields.extend(job.application_fields or [])
        for update in job.updates or []:
            fields.extend(update["fields"])
    biodata = []
    for key in sorted(BIODATA_FIELDS):
        label = key.replace("_", " ").capitalize()
        label = {"reg_no": "Registration number", "cgpa": "CGPA",
                 "program_id": "Program", "degree_id": "Degree"}.get(key, label)
        field = {"id": key, "label": label, "source": "biodata", "field": key}
        biodata.append({**field, "type": get_field_type(field)})
    return {
        "biodata_fields": biodata,
        "custom_types": sorted(SUPPORTED_FIELD_TYPES),
        "placement_rules": sorted(PLACEMENT_RULES),
        "application_statuses": sorted(APPLICATION_STATUSES),
        "used_field_ids": [field["id"] for field in fields],
    }


def report_options():
    return {
        "columns": sorted(REPORT_COLUMNS),
        "student": {"group_by": sorted(STUDENT_GROUP_FIELDS | PLACEMENT_GROUP_FIELDS),
                    "placement_status": ["ALL", "PLACED", "UNPLACED"]},
        "company": {"group_by": ["company_name"], "placement_status": ["ALL", "PLACED"]},
    }


def placement_options():
    jobs, names = job_catalog()
    types = set()
    for job in jobs:
        job["posted"] = job["status"] in POSTED
        job["can_update_results"] = job["status"] in ("PUBLISHED", "CLOSED")
        if job["posted"] and job["job_type"]:
            types.add(job["job_type"])
        job["label"] = (f'{job["company"]} — {job["job_title"]} '
                        f'({job["status"]}, #{job["job_id"]})')
    years = StudentAcademics.objects.values_list("admission_year", "graduation_year").distinct()
    return {
        "companies": sorted(names.values(), key=str.casefold),
        "jobs": jobs[::-1],
        "job_types": sorted(types, key=str.casefold),
        **program_options(include_inactive=True),
        "batches": sorted({a for a, _ in years if a}, reverse=True),
        "graduation_years": sorted({g for _, g in years if g}, reverse=True),
    }


class StudentSearch(serializers.Serializer):
    search = serializers.CharField(min_length=2, max_length=150)
    offset = serializers.IntegerField(min_value=0, max_value=2147483647, default=0)


def student_options(params):
    query = read_query(StudentSearch, params)
    term = query["search"]
    offset = query["offset"]
    matches = Students.objects.filter(
        Q(name__icontains=term) | Q(reg_no__startswith=term), is_active=True
    ).order_by("name", "reg_no").values("reg_no", "name")
    rows = list(matches[offset:offset + 26])
    return {"results": rows[:25], "has_more": len(rows) > 25, "offset": offset}


def job_options(job_id):
    job = get_object_or_404(JobPostings, pk=job_id)
    rounds = job.recruitment_timeline or []
    result = {"job_id": job.pk, "company_name": job.company_name, "job_title": job.job_title,
              "status": job.status, "rounds": rounds, "actions": [], "candidates": []}
    if job.status not in ("PUBLISHED", "CLOSED"):
        return result

    # Resolve source stages with the same rules used when publishing results.
    actions = result["actions"]

    def add(status, rid, label):
        source, current, target = recruitment_transition(job, status, rid)
        actions.append({"label": label, "status": status, "round_id": target,
                        "source_status": source, "source_round_id": current})

    add("REJECTED", None, "Reject initial application")
    for position, item in enumerate(rounds, start=1):
        label = f'round {position} — {item["name"]}'
        add("SHORTLISTED", item["round_id"], f"Shortlist for {label}")
        add("REJECTED", item["round_id"], f"Reject at {label}")
    add("SELECTED", None, "Publish final selection")
    for status, label in (("PLACED", "Confirm placement"), ("OFFER_DECLINED", "Record declined offer")):
        actions.append({"label": label, "status": status, "round_id": None,
                        "source_status": "SELECTED", "source_round_id": None})

    apps = list(JobApplications.objects.filter(
        job=job, status__in=["APPLIED", "SHORTLISTED", "SELECTED"]
    ).order_by("reg_no_id").select_related("reg_no").only(
        "status", "current_round", "completed_updates", "reg_no__name"))
    blocked = progression_errors(job, apps, lock=False) if apps else {}
    by_stage = defaultdict(list)
    for app in apps:
        stage = None if app.status == "SELECTED" else app.current_round
        by_stage[app.status, stage].append(app.reg_no_id)
        result["candidates"].append({
            "reg_no": app.reg_no_id, "name": app.reg_no.name, "status": app.status,
            "current_round": app.current_round, "blocked_reasons": blocked.get(app.reg_no_id, []),
        })
    for action in actions:
        candidates = by_stage[action["source_status"], action["source_round_id"]]
        allow_blocked = action["status"] in ("REJECTED", "OFFER_DECLINED")
        action["reg_nos"] = [reg for reg in candidates if allow_blocked or reg not in blocked]
    return result
