import logging
import requests
from django.conf import settings

logger = logging.getLogger(__name__)


def send_email(email, subject, message):
    key = settings.SENDER_API_KEY.strip()
    if key.lower().startswith("bearer "):
        key = key[7:].strip()
    if not key:
        logger.error("Sender API key is empty")
        return False
    url = "https://api.sender.net/v2/message/send"

    headers = {
        "Authorization": f"Bearer {key}",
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

    except requests.RequestException as exc:
        logger.error("Sender request failed (%s)", type(exc).__name__)
        return False

    # Provider responses can include sensitive recipient and message data.
    if response.status_code == 401:
        logger.error("Sender authentication failed (401). Check SENDER_API_KEY.")
        return False
    if not 200 <= response.status_code < 300:
        logger.error("Sender rejected mail (HTTP %s)", response.status_code)
        return False
    try:
        body = response.json()
    except ValueError:
        body = None
    if isinstance(body, dict) and body.get("success") is False:
        logger.error("Sender reported unsuccessful delivery submission")
        return False
    return True
