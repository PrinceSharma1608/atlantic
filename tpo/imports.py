"""Preview and commit job-specific Excel imports using the normal TPO services."""

from collections import Counter, defaultdict
from hashlib import sha256
import json
import re

from django.core import signing
from django.db import transaction
from rest_framework.exceptions import ValidationError

from database.models import JobApplications, StudentPlacements
from . import services
from .workbooks import read_workbook

PREVIEW_SECONDS = 600
SALT = "atlantix.tpo.spreadsheet.v1"


def _applicant(job, app, row):
    status = str(row.get("status", "SELECTED")).upper()
    round_id = row.get("round_id")
    if round_id is not None:
        if not re.fullmatch(r"[1-9][0-9]{0,9}", str(round_id)):
            raise ValidationError("round_id must be a positive integer")
        round_id = int(round_id)
    elif status == "REJECTED":
        round_id = app.current_round
    source, previous, target = services.recruitment_transition(job, status, round_id)
    if (app.status, app.current_round) != (source, previous):
        raise ValidationError("Applicant is not at the required recruitment stage")
    return {"status": status, "round_id": target}


def _placement(job, app, row):
    if app.status != "SELECTED":
        raise ValidationError("Placement requires a SELECTED application")
    row = row.copy()
    try:
        details = json.loads(row.pop("placement_details", "{}"))
        if not isinstance(details, dict):
            raise ValueError
        # Reject invalid JSON numbers and unpaired Unicode before the database write.
        encoded = json.dumps(details, allow_nan=False, ensure_ascii=False)
        encoded.encode("utf-8")
        if "\\u0000" in encoded:
            raise ValueError
    except (ValueError, TypeError, RecursionError):
        raise ValidationError("placement_details must be a valid JSON object")
    if "location" in row:
        if not isinstance(row["location"], str) or "location" in details:
            raise ValidationError("Provide location once, as text")
        details["location"] = row.pop("location")
    if details.get("unpaid") is True:
        row.setdefault("ctc", None)
    row["placement_details"] = details
    return services.placement_values(job, row)


def _plan(job, kind, records, reject_remaining, confirm):
    by_reg = {row["reg_no"]: number for number, row in records}
    query = JobApplications.objects.filter(job=job)
    if not reject_remaining:
        query = query.filter(reg_no_id__in=by_reg)
    if confirm:
        query = query.select_for_update()
    apps = {app.reg_no_id: app for app in query.order_by("application_id")}
    already_placed = set(StudentPlacements.objects.filter(
        job=job, reg_no__in=by_reg
    ).values_list("reg_no", flat=True))
    rows, advancing, errors = [], [], []
    for number, data in records:
        reg = data["reg_no"]
        app = apps.get(reg)
        try:
            if not app:
                raise ValidationError("No application for this job")
            if reg in already_placed:
                raise ValidationError("Placement already recorded for this job")
            if kind == "applicants":
                values = _applicant(job, app, data)
            else:
                values = {"status": "PLACED", **_placement(job, app, data)}
            if values["status"] != "REJECTED":
                advancing.append(app)
            rows.append({"row": number, "reg_no": reg, **values})
        except ValidationError as exc:
            errors.append({"row": number, "reg_no": reg, "message": str(exc.detail[0])})
    if advancing:
        issues = services.progression_errors(job, advancing, lock=confirm)
        for reg, reasons in issues.items():
            errors.append({"row": by_reg[reg], "reg_no": reg, "message": ". ".join(reasons)})
    if errors:
        raise ValidationError({"errors": sorted(errors, key=lambda item: item["row"])})

    remaining = []
    if reject_remaining:
        transitions = {(r["status"], r["round_id"]) for r in rows}
        if len(transitions) != 1 or rows[0]["status"] == "REJECTED":
            raise ValidationError("reject_remaining requires a single selection or shortlist stage")
        first = apps[rows[0]["reg_no"]]
        remaining = sorted(
            reg for reg, app in apps.items()
            if reg not in by_reg and app.status == first.status and app.current_round == first.current_round
        )
    versions = [(reg, apps[reg].pk, apps[reg].updated_at.isoformat(), apps[reg].status, apps[reg].current_round)
                for reg in sorted(set(by_reg).union(remaining))]
    return rows, remaining, versions


def _apply(job_id, kind, rows, tpo_id, remaining, reject_remaining):
    if kind == "placements":
        placements = [{k: v for k, v in row.items() if k not in ("status", "row")} for row in rows]
        services.confirm_placements(job_id, {"placements": placements}, tpo_id)
        return
    groups = defaultdict(list)
    for row in rows:
        groups[row["status"], row["round_id"]].append(row["reg_no"])
    for (status, round_id), numbers in groups.items():
        result = services.update_job_applicants(job_id, {
            "reg_nos": numbers, "status": status, "round_id": round_id,
            "reject_remaining": reject_remaining,
        }, tpo_id)
        if sorted(result["rejected_students"]) != remaining:
            raise ValidationError("The rejection list changed. Preview the file again.")


def import_workbook(request, job_id, kind, tpo_id):
    fields = {"file", "mode", "preview_token"}
    if kind == "applicants":
        fields.add("reject_remaining")
    if set(request.data) - fields or any(len(request.data.getlist(k)) != 1 for k in request.data):
        raise ValidationError("Unexpected or duplicate form field")
    mode = request.data.get("mode", "preview")
    if mode not in ("preview", "confirm"):
        raise ValidationError("Choose preview or confirm")
    flag = request.data.get("reject_remaining", "false")
    if not isinstance(flag, str) or flag.lower() not in ("true", "false"):
        raise ValidationError("reject_remaining must be true or false")
    reject_remaining = flag.lower() == "true"
    token = request.data.get("preview_token")
    if mode == "confirm":
        if not isinstance(token, str) or not token or len(token) > 1024:
            raise ValidationError("A preview_token is required to confirm")
        try:
            expected = signing.loads(token, salt=SALT, max_age=PREVIEW_SECONDS)
        except signing.BadSignature as exc:
            raise ValidationError("Invalid or expired token. Preview the file again.") from exc
    elif token is not None:
        raise ValidationError("Use mode=confirm with a preview_token")

    content, records = read_workbook(request.FILES.get("file"), kind)
    with transaction.atomic():
        job = services._locked_job(job_id)
        rows, remaining, versions = _plan(job, kind, records, reject_remaining, mode == "confirm")
        # The signature covers both the exact file and everyone affected, including omitted rows.
        context = [job.pk, job.updated_at.isoformat(), kind, tpo_id, reject_remaining, versions, remaining, rows]
        digest = sha256(content + json.dumps(context, default=str).encode()).hexdigest()
        counts = Counter(row["status"] for row in rows)
        if remaining:
            counts["REJECTED"] += len(remaining)
        result = {"job_id": job_id, "mode": mode, "counts": dict(counts),
                  "rows": rows, "rejected_remaining": remaining}
        if mode == "preview":
            result["preview_token"] = signing.dumps(digest, salt=SALT)
            result["expires_in"] = PREVIEW_SECONDS
        else:
            if digest != expected:
                raise ValidationError("Preview no longer matches. Preview the file again.")
            _apply(job_id, kind, rows, tpo_id, remaining, reject_remaining)
        return result
