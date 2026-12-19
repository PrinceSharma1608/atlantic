
import json

from django.utils import timezone
from django.db.models import Q
from rest_framework.exceptions import ValidationError

from database.models import Notifications


def student_notifications(reg_no, limit, offset):
    # Only public broadcasts and explicitly addressed messages. Never return recipients.
    rows = Notifications.objects.filter(
        Q(recipients={"all": True}) | Q(recipients__reg_nos__contains=[reg_no])
    ).order_by("-created_at", "-notification_id").values(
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
