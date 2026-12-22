"""Shared company and job choices for placement controls and reports."""

from django.db.models import F
from rest_framework.exceptions import ValidationError

from database.models import JobPostings


POSTED = ("PUBLISHED", "CLOSED", "COMPLETED")


def job_catalog():
    rows = JobPostings.objects.order_by("job_id").values(
        "job_id", "company_name", "job_title", "status", "opens_at", "closes_at",
        job_type=F("job_details__job_type"),
    )
    names = {}
    jobs = list(rows)
    for job in jobs:
        name = job["company_name"].strip()
        if job["status"] in POSTED and name:
            names.setdefault(name.casefold(), name)
        if not isinstance(job["job_type"], str) or not job["job_type"].strip():
            job["job_type"] = None
    for job in jobs:
        name = job["company_name"].strip()
        job["company"] = names.get(name.casefold(), name)
    return jobs, names


def company_scope(filters):
    jobs, names = job_catalog()
    requested = filters.get("companies", [])
    if not isinstance(requested, list) or any(
        not isinstance(name, str) or name.strip().casefold() not in names for name in requested
    ):
        raise ValidationError({"companies": "Choose companies from the posted jobs"})
    companies = {names[name.strip().casefold()] for name in requested}
    selected = {}
    for job in jobs:
        if job["status"] not in POSTED:
            continue
        if companies and job["company"] not in companies:
            continue
        if filters.get("job_ids") and job["job_id"] not in filters["job_ids"]:
            continue
        if filters.get("job_types") and job["job_type"] not in filters["job_types"]:
            continue
        selected[job["job_id"]] = job["company"]
    return selected
