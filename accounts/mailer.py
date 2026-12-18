import logging
from django.conf import settings
from django.core.mail import send_mail

logger = logging.getLogger(__name__)


# ==================== SENDER (DISABLED) ====================


import requests

def send_email(email, subject, message):

    url = "https://api.sender.net/v2/message/send"

    headers = {
        "Authorization": f"Bearer {settings.SENDER_API_KEY}",
        "Content-Type": "application/json",
        "Accept": "application/json"
    }

    payload = {
        "from": {
            "email": settings.SENDER_EMAIL,
            "name": settings.SENDER_NAME
        },
        "to": {
            "email": email
        },
        "subject": subject,
        "text": message
    }

    try:
        response = requests.post(
            url,
            headers=headers,
            json=payload,
            timeout=10
        )

        print("Status Code:", response.status_code)
        print("Response:", response.text)

        return 200 <= response.status_code < 300

    except requests.RequestException as e:
        print("Error:", e)
        return False
"""


# ==================== GMAIL (ACTIVE) ====================

def send_email(email, subject, message):
    try:
        return send_mail(
            subject=subject,
            message=message,
            from_email=settings.DEFAULT_FROM_EMAIL,
            recipient_list=[email],
            fail_silently=False
        ) == 1

    except Exception:
        logger.exception("Gmail sending failed")
        return False
        """