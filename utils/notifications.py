
import json

from django.utils import timezone
from rest_framework.exceptions import ValidationError

from database.models import Notifications


def send_notification(*, title, message, recipients, type="NOTIFICATION"):

    if type not in ("NOTIFICATION", "ANNOUNCEMENT"):
        raise ValidationError({"message": "Invalid notification type"})

    if not isinstance(title, str) or not title.strip() or len(title.strip()) > 255:
        raise ValidationError({"message": "Title must contain 1 to 255 characters"})

    if not isinstance(message, str) or not message.strip():
        raise ValidationError({"message": "Message is required"})

    # Do not resolve recipient filters or infer their matching semantics yet.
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
