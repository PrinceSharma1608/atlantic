
import json

from django.utils import timezone
from django.db.models import Max, Q
from rest_framework.exceptions import ValidationError

from database.models import JobPostings, Notifications, StudentAcademics


def validate_audience(recipients):
    if isinstance(recipients, dict) and len(recipients) == 1:
        key, value = next(iter(recipients.items()))
        if key == "all" and value is True:
            return recipients
        if key == "reg_nos" and isinstance(value, list) and value and all(
            isinstance(reg, str) and len(reg) == 10 and reg.isascii() and reg.isdigit()
            for reg in value
        ):
            return recipients
        if key in ("batch", "batch_year", "degree_id", "program_id") and type(value) is int:
            if key in ("batch", "batch_year") and 1900 <= value <= 2100:
                return {"batch": value}
            if key in ("degree_id", "program_id") and 0 < value <= 2147483647:
                return recipients
    raise ValidationError({"recipients": "Choose one audience: all, reg_nos, batch, degree_id or program_id"})


def student_inbox(reg_no):
    audience = Q(recipients={"all": True}) | Q(recipients__reg_nos__contains=[reg_no])
    profile = StudentAcademics.objects.filter(reg_no_id=reg_no).values(
        "admission_year", "program_id", "program__degree_id"
    ).first()
    if profile:
        for key, field in (("batch", "admission_year"), ("batch_year", "admission_year"),
                           ("degree_id", "program__degree_id"), ("program_id", "program_id")):
            if profile[field] is not None:
                audience |= Q(recipients={key: profile[field]})
    return Notifications.objects.filter(audience)


def student_activity(reg_no):
    latest = student_inbox(reg_no).aggregate(
        notifications=Max("notification_id"),
        announcements=Max("notification_id", filter=Q(type="ANNOUNCEMENT")),
    )
    # A draft can be published after a newer job, so a max ID would miss it.
    latest["jobs"] = list(JobPostings.objects.filter(status="PUBLISHED")
                          .order_by("job_id").values_list("job_id", flat=True))
    return latest


def student_notifications(reg_no, limit, offset, announcements_only=False):
    rows = student_inbox(reg_no)
    if announcements_only:
        rows = rows.filter(type="ANNOUNCEMENT")
    rows = rows.order_by("-created_at", "-notification_id").values(
        "notification_id", "type", "title", "message", "created_at"
    )
    page = list(rows[offset:offset + limit + 1])
    return {"notifications": page[:limit], "has_more": len(page) > limit}


def send_notification(*, title, message, recipients, type="NOTIFICATION"):

    if type not in ("NOTIFICATION", "ANNOUNCEMENT"):
        raise ValidationError({"message": "Invalid notification type"})

    if not isinstance(title, str) or not title.strip() or len(title.strip()) > 255:
        raise ValidationError({"message": "Title must contain 1 to 255 characters"})

    if not isinstance(message, str) or not message.strip():
        raise ValidationError({"message": "Message is required"})

    # Reject blank/non-object recipients; never silently broadcast.
    if not isinstance(recipients, dict) or not recipients:
        raise ValidationError({"message": "Recipients must be a non-empty JSON object"})

    try:
        json.dumps(recipients, allow_nan=False)
    except (TypeError, ValueError, OverflowError):
        raise ValidationError({"message": "Recipients must be valid JSON"})

    return Notifications.objects.create(
        type=type,
        title=title.strip(),
        message=message.strip(),
        recipients=recipients,
        created_at=timezone.now(),
    )
