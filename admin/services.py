from datetime import timedelta

from django.db.models import Count, Q
from django.utils import timezone
from rest_framework.exceptions import PermissionDenied

from accounts.Auth import STAFF_ROLES
from database.models import (
    JobApplications, JobPostings, ProfileCorrectionRequests, StudentPlacements,
    Students, Tpo,
)
from .models import Feedback


def reporter_role(token):
    if token.get("role") == "student":
        return "student"
    if token.get("role") == "tpo":
        # Assignments can change during the lifetime of a JWT.
        current = Tpo.objects.filter(pk=token["user_id"]).values_list("role", flat=True).first()
        for public, stored in STAFF_ROLES.items():
            if current == stored:
                return public
    raise PermissionDenied("Account role unavailable")


def submit_feedback(token, data):
    row = Feedback.objects.create(
        reporter_id=str(token["user_id"]), reporter_role=reporter_role(token), **data
    )
    return {"feedback_id": row.pk, "type": row.type, "created_at": row.created_at}


def feedback_counts(rows):
    return rows.aggregate(
        total=Count("pk"),
        feedback=Count("pk", filter=Q(type=Feedback.Type.FEEDBACK)),
        issues=Count("pk", filter=Q(type=Feedback.Type.ISSUE)),
    )


def inbox(filters):
    rows = Feedback.objects.all()
    for field in ("type", "reporter_role"):
        if field in filters:
            rows = rows.filter(**{field: filters[field]})
    if "search" in filters:
        term = filters["search"]
        rows = rows.filter(Q(title__icontains=term) | Q(message__icontains=term) |
                           Q(page__icontains=term) | Q(reporter_id=term))
    if "from_date" in filters:
        rows = rows.filter(created_at__date__gte=filters["from_date"])
    if "to_date" in filters:
        rows = rows.filter(created_at__date__lte=filters["to_date"])
    limit, offset = filters["limit"], filters["offset"]
    counts = feedback_counts(rows)
    return {
        "counts": counts, "limit": limit, "offset": offset,
        "has_more": offset + limit < counts["total"],
        "results": list(rows.values()[offset:offset + limit]),
    }


def dashboard():
    now = timezone.now()
    week = now - timedelta(days=7)
    students = Students.objects.aggregate(
        registered=Count("pk"),
        active=Count("pk", filter=Q(is_active=True)),
        registered_last_7_days=Count("pk", filter=Q(created_at__gte=week)),
        verified_active=Count("pk", filter=Q(
            is_active=True, studentacademics__profile_verified=1, studentacademics__cgpa__isnull=False
        )),
    )
    students["inactive"] = students["registered"] - students["active"]
    staff = Tpo.objects.aggregate(
        registered=Count("pk"),
        pending_role=Count("pk", filter=Q(role__isnull=True)),
        **{key.lower(): Count("pk", filter=Q(role=role)) for key, role in STAFF_ROLES.items()},
    )
    jobs = JobPostings.objects.aggregate(
        total=Count("pk"),
        open_now=Count("pk", filter=Q(status="PUBLISHED", opens_at__lte=now, closes_at__gt=now)),
        **{status.lower(): Count("pk", filter=Q(status=status))
           for status in ("DRAFT", "PUBLISHED", "CLOSED", "COMPLETED")},
    )
    applications = JobApplications.objects.aggregate(
        total=Count("pk"), awaiting_confirmation=Count("pk", filter=Q(status="SELECTED"))
    )
    placements = StudentPlacements.objects.filter(
        reg_no__in=Students.objects.filter(is_active=True).values("reg_no")
    ).aggregate(confirmed_offers=Count("pk"), placed_students=Count("reg_no", distinct=True))
    placements["placement_percentage"] = (
        round(100 * placements["placed_students"] / students["active"], 2) if students["active"] else 0
    )
    return {
        "generated_at": now,
        "total_registered": students["registered"] + staff["registered"],
        "students": students, "staff": staff, "jobs": jobs,
        "applications": applications, "placements": placements,
        "pending_corrections": ProfileCorrectionRequests.objects.filter(status="PENDING").count(),
        "feedback": feedback_counts(Feedback.objects.all()),
    }
